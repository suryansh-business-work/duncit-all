package com.duncit.crm.telephony

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.DocumentsContract
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException

/**
 * A folder the person chose for their call recordings (Settings › Calling &
 * recording), read through Android's folder picker. It finds what the media
 * index never shows: a recorder app that saves into a hidden folder, or one
 * with a .nomedia file in it (MIUI, many third-party recorders). Android
 * keeps the read access across restarts; nothing outside the folder is read.
 */
internal object RecordingFolder {
  private const val REQUEST_CODE = 4107
  private const val STORAGE_AUTHORITY = "com.android.externalstorage.documents"
  /** Sub-folders looked into below the chosen one (a recorder that files by date or by contact). */
  private const val MAX_DEPTH = 2
  private val AUDIO_EXTENSIONS = setOf("m4a", "mp3", "amr", "aac", "wav", "ogg", "opus", "3gp", "awb", "flac")

  private var pending: Promise? = null

  /** Open the folder picker, starting in `initialPath` (e.g. "Recordings/Call") when given. */
  fun pick(activity: Activity?, initialPath: String?, promise: Promise) {
    if (activity == null) {
      promise.reject(CodedException("ERR_NO_ACTIVITY", "The app is not in front", null))
      return
    }
    pending?.resolve(null)
    pending = promise
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
      Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
    )
    if (!initialPath.isNullOrBlank()) {
      val start = DocumentsContract.buildDocumentUri(STORAGE_AUTHORITY, "primary:${initialPath.trim('/')}")
      intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, start)
    }
    activity.runOnUiThread { activity.startActivityForResult(intent, REQUEST_CODE) }
  }

  /** The picker's answer: the folder (kept readable across restarts) or null when the person backed out. */
  fun onResult(context: Context, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST_CODE) return
    val promise = pending ?: return
    pending = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve(null)
      return
    }
    context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
    promise.resolve(mapOf("uri" to uri.toString(), "label" to labelOf(uri)))
  }

  /** "primary:Recordings/Call" → "Recordings/Call"; another volume keeps its name in front. */
  private fun labelOf(tree: Uri): String {
    val id = DocumentsContract.getTreeDocumentId(tree)
    return if (id.startsWith("primary:")) id.removePrefix("primary:") else id
  }

  fun hasAccess(context: Context, uri: String): Boolean =
    context.contentResolver.persistedUriPermissions.any { it.uri.toString() == uri && it.isReadPermission }

  fun release(context: Context, uri: String): Boolean = try {
    context.contentResolver.releasePersistableUriPermission(Uri.parse(uri), Intent.FLAG_GRANT_READ_URI_PERMISSION)
    true
  } catch (_: SecurityException) {
    false
  }

  private fun isAudio(name: String, mime: String): Boolean =
    mime.startsWith("audio/") || name.substringAfterLast('.', "").lowercase() in AUDIO_EXTENSIONS

  private fun durationOf(context: Context, uri: Uri): Long = try {
    MediaMetadataRetriever().run {
      try {
        setDataSource(context, uri)
        extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
      } finally {
        release()
      }
    }
  } catch (_: RuntimeException) {
    0L
  }

  /** Audio files in the folder (and two levels below it) last written between the two times. */
  fun between(context: Context, treeUri: String, fromMs: Long, toMs: Long): List<RecordingFile> {
    val tree = Uri.parse(treeUri)
    if (!hasAccess(context, treeUri)) throw CodedException("ERR_FOLDER_ACCESS", "The recording folder can no longer be read", null)
    val out = ArrayList<RecordingFile>()
    walk(context, tree, DocumentsContract.getTreeDocumentId(tree), labelOf(tree), 0, fromMs, toMs, out)
    return out
  }

  private fun walk(
    context: Context,
    tree: Uri,
    documentId: String,
    path: String,
    depth: Int,
    fromMs: Long,
    toMs: Long,
    out: MutableList<RecordingFile>,
  ) {
    val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, documentId)
    val projection = arrayOf(
      DocumentsContract.Document.COLUMN_DOCUMENT_ID,
      DocumentsContract.Document.COLUMN_DISPLAY_NAME,
      DocumentsContract.Document.COLUMN_SIZE,
      DocumentsContract.Document.COLUMN_LAST_MODIFIED,
      DocumentsContract.Document.COLUMN_MIME_TYPE,
    )
    context.contentResolver.query(children, projection, null, null, null)?.use { cursor ->
      while (cursor.moveToNext()) {
        val id = cursor.getString(0)
        val name = cursor.getString(1).orEmpty()
        val mime = cursor.getString(4).orEmpty()
        if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
          if (depth < MAX_DEPTH) walk(context, tree, id, "$path/$name", depth + 1, fromMs, toMs, out)
          continue
        }
        val modified = cursor.getLong(3)
        if (modified !in fromMs..toMs || !isAudio(name, mime)) continue
        val uri = DocumentsContract.buildDocumentUriUsingTree(tree, id)
        out.add(
          RecordingFile(
            uri = uri.toString(),
            name = name,
            sizeBytes = cursor.getLong(2),
            addedAtMs = modified,
            modifiedAtMs = modified,
            durationMs = durationOf(context, uri),
            mimeType = mime,
            relativePath = "$path/",
          ),
        )
      }
    }
  }
}

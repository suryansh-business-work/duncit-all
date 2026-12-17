package com.duncit.venue.rtspframes

import android.graphics.ImageFormat
import android.media.Image

/**
 * One decoded camera picture (YUV 4:2:0) → the person detector's square RGB
 * input, in memory only. The whole picture is stretched by nearest neighbour,
 * exactly like the phone path (pictureToModelInput in the app's TypeScript):
 * nothing is cropped, so the model's 0..1 boxes map straight back onto the
 * door line and table boxes the owner drew on the full picture.
 */
internal object FrameScaler {
  /** Writes `size` × `size` RGB bytes into [out]. False when the picture is not YUV 4:2:0 or empty. */
  fun toModelInput(image: Image, size: Int, out: ByteArray): Boolean {
    if (image.format != ImageFormat.YUV_420_888 || image.planes.size < 3) return false
    val crop = image.cropRect
    val width = crop.width()
    val height = crop.height()
    if (width <= 0 || height <= 0 || out.size < size * size * 3) return false
    val luma = image.planes[0]
    val blue = image.planes[1]
    val red = image.planes[2]
    // The source column of each output column, worked out once per picture.
    val columns = IntArray(size) { x -> crop.left + minOf(width - 1, ((x + 0.5) * width / size).toInt()) }
    var o = 0
    for (y in 0 until size) {
      val sy = crop.top + minOf(height - 1, ((y + 0.5) * height / size).toInt())
      val lumaRow = sy * luma.rowStride
      val blueRow = (sy / 2) * blue.rowStride
      val redRow = (sy / 2) * red.rowStride
      for (sx in columns) {
        val c = 298 * maxOf(0, byteAt(luma, lumaRow + sx * luma.pixelStride) - 16)
        val d = byteAt(blue, blueRow + (sx / 2) * blue.pixelStride) - 128
        val e = byteAt(red, redRow + (sx / 2) * red.pixelStride) - 128
        // BT.601 limited range, as video decoders hand it out.
        out[o] = clamp((c + 409 * e + 128) shr 8)
        out[o + 1] = clamp((c - 100 * d - 208 * e + 128) shr 8)
        out[o + 2] = clamp((c + 516 * d + 128) shr 8)
        o += 3
      }
    }
    return true
  }

  private fun byteAt(plane: Image.Plane, index: Int): Int = plane.buffer.get(index).toInt() and 0xFF

  private fun clamp(value: Int): Byte = value.coerceIn(0, 255).toByte()
}

package com.duncit.venue.rtspframes

import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import java.io.ByteArrayOutputStream

/**
 * One decoded camera picture (YUV 4:2:0) as a small JPEG for the venue's live
 * view, in memory only. A big picture is thinned to about 640 pixels wide by
 * taking every n-th pixel, so a 4K recorder channel costs a phone's internet
 * no more than a small one.
 */
internal object FrameJpeg {
  private const val MAX_WIDTH = 640
  private const val QUALITY = 55

  /** Null when the picture is not YUV 4:2:0 or empty. */
  fun of(image: Image): ByteArray? {
    if (image.format != ImageFormat.YUV_420_888 || image.planes.size < 3) return null
    val crop = image.cropRect
    val step = maxOf(1, (crop.width() + MAX_WIDTH - 1) / MAX_WIDTH)
    // NV21 stores colour for every 2 × 2 pixels: both sides are even.
    val width = crop.width() / step and 1.inv()
    val height = crop.height() / step and 1.inv()
    if (width <= 0 || height <= 0) return null
    val nv21 = ByteArray(width * height * 3 / 2)
    val luma = image.planes[0]
    var o = 0
    for (y in 0 until height) {
      val row = (crop.top + y * step) * luma.rowStride
      for (x in 0 until width) {
        nv21[o++] = luma.buffer.get(row + (crop.left + x * step) * luma.pixelStride)
      }
    }
    val blue = image.planes[1]
    val red = image.planes[2]
    for (y in 0 until height / 2) {
      val sy = (crop.top / 2) + y * step
      for (x in 0 until width / 2) {
        val sx = (crop.left / 2) + x * step
        nv21[o++] = red.buffer.get(sy * red.rowStride + sx * red.pixelStride)
        nv21[o++] = blue.buffer.get(sy * blue.rowStride + sx * blue.pixelStride)
      }
    }
    val jpeg = ByteArrayOutputStream()
    YuvImage(nv21, ImageFormat.NV21, width, height, null).compressToJpeg(Rect(0, 0, width, height), QUALITY, jpeg)
    return jpeg.toByteArray()
  }
}

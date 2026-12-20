export async function makeFont(wasm) {
  const face = new FontFace("Nunito", "url(./nunito.woff2)", { weight: "200 1000" })
  document.fonts.add(await face.load())
  const sheet = document.createElement("canvas")
  sheet.width = 64 * 95
  sheet.height = 64
  const pen = sheet.getContext("2d", { willReadFrequently: true })
  pen.fontKerning = "none"
  const length = wasm.font_bytes()
  const ptr = wasm.blood_alloc(length, 8)
  const row = wasm.blood_alloc(sheet.width * sheet.height * 4, 8)
  const metrics = wasm.blood_alloc(95 * 8, 8)
  const widths = new Float64Array(wasm.memory.buffer, metrics, 95)
  for (let style = 0; style < wasm.font_count(); style++) {
    const size = wasm.font_size(style)
    pen.font = `${wasm.font_weight(style)} ${size}px Nunito`
    pen.clearRect(0, 0, sheet.width, sheet.height)
    for (let i = 0; i < 95; i++) {
      const glyph = String.fromCharCode(i + 32)
      widths[i] = pen.measureText(glyph).width
      pen.fillText(glyph, i * 64 + 3, 5 + Math.round(size * .74))
    }
    const pixels = pen.getImageData(0, 0, sheet.width, sheet.height).data
    new Uint8Array(wasm.memory.buffer, row, pixels.length).set(pixels)
    wasm.font_row(ptr, length, style, metrics, widths.length, row, pixels.length)
  }
  return { ptr, length }
}

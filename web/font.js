export async function makeFont(wasm) {
  const face = new FontFace("Nunito", "url(./nunito.woff2)", { weight: "200 1000" })
  document.fonts.add(await face.load())
  const sheet = document.createElement("canvas")
  sheet.width = 64 * 95
  sheet.height = 64
  const pen = sheet.getContext("2d", { willReadFrequently: true })
  pen.fontKerning = "none"
  const length = wasm.font_count() * 95 * 4100
  const ptr = wasm.blood_alloc(length, 8)
  const dest = new Uint8Array(wasm.memory.buffer, ptr, length)
  for (let style = 0; style < wasm.font_count(); style++) {
    const size = wasm.font_size(style)
    pen.font = `${wasm.font_weight(style)} ${size}px Nunito`
    pen.clearRect(0, 0, sheet.width, sheet.height)
    for (let i = 0; i < 95; i++) {
      const glyph = String.fromCharCode(i + 32)
      dest[(95 * style + i) * 4100] = Math.round(pen.measureText(glyph).width * 4)
      pen.fillText(glyph, i * 64 + 3, 5 + Math.round(size * .74))
    }
    const pixels = pen.getImageData(0, 0, sheet.width, sheet.height).data
    for (let y = 0; y < 64; y++) {
      for (let i = 0; i < 95; i++) {
        const to = (95 * style + i) * 4100 + y * 64 + 4
        const from = (y * 95 + i) * 64
        for (let x = 0; x < 64; x++) dest[to + x] = pixels[(from + x) * 4 + 3]
      }
    }
  }
  return { ptr, length }
}

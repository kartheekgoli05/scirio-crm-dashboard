import puppeteer from 'puppeteer'
import { resolve } from 'path'
import { fileURLToPath } from 'url'
import { dirname } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))

const htmlPath = resolve(__dirname, 'SciRio_GoogleSheet_Setup_Guide.html')
const pdfPath  = resolve(__dirname, 'SciRio_GoogleSheet_Setup_Guide.pdf')

console.log('Launching browser...')
const browser = await puppeteer.launch({ headless: 'new' })
const page    = await browser.newPage()

console.log('Loading HTML...')
await page.goto(`file:///${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'networkidle0', timeout: 30000 })

// Wait for Google Fonts to load
await new Promise(r => setTimeout(r, 2000))

console.log('Generating PDF...')
await page.pdf({
  path: pdfPath,
  format: 'A4',
  printBackground: true,
  margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
  displayHeaderFooter: false,
})

await browser.close()
console.log(`✅ PDF saved: ${pdfPath}`)

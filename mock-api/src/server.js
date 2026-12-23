import { createApp } from './app.js'

const host = process.env.MOCK_API_HOST || '127.0.0.1'
const port = Number(process.env.MOCK_API_PORT || 3010)

createApp().listen(port, host, () => {
  console.log(`Mock API listening on http://${host}:${port}`)
})

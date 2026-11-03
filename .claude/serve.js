// Статическая раздача макетов art/ — чтобы открыть бандл в браузере и сверить с ним страницу.
//   http://localhost:4610/                      → список макетов
//   http://localhost:4610/Volley Time Landing.html
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', 'art');
const PORT = 4610;
http.createServer((req, res) => {
  const name = path.basename(decodeURIComponent(req.url.split('?')[0]));
  if (!name) {
    const list = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<meta charset="utf-8"><ul>${list.map(f => `<li><a href="/${encodeURIComponent(f)}">${f}</a></li>`).join('')}</ul>`);
    return;
  }
  fs.readFile(path.join(ROOT, name), (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
}).listen(PORT, () => console.log('art: listening on ' + PORT));

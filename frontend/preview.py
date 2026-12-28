from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
import os
import webbrowser


class FrontendHandler(SimpleHTTPRequestHandler):
    # Windows 文件关联可能将 .js 标记成 text/plain，浏览器会拒绝加载 ES 模块。
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def end_headers(self):
        if Path(self.path.partition('?')[0]).suffix in ('', '.html', '.js', '.css', '.json'):
            self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


root = Path(__file__).resolve().parent
handler = partial(FrontendHandler, directory=str(root))
try:
    server = ThreadingHTTPServer(('127.0.0.1', 8765), handler)
except OSError:
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
with server:
    url = f'http://127.0.0.1:{server.server_port}/?mock=1'
    print(url, flush=True)
    if os.getenv('LINK_LINK_NO_OPEN') != '1':
        webbrowser.open(url)
    server.serve_forever()

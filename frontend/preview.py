from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
import webbrowser
root = Path(__file__).resolve().parent
handler = partial(SimpleHTTPRequestHandler, directory=str(root))
try:
    server = ThreadingHTTPServer(('127.0.0.1', 8765), handler)
except OSError:
    server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
with server:
    url = f'http://127.0.0.1:{server.server_port}/?mock=1'
    print(url, flush=True)
    webbrowser.open(url)
    server.serve_forever()

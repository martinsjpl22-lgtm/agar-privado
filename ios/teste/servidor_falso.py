# Servidor de teste que imita o Render a acordar: responde 503 durante uns segundos e depois "ok".
import http.server
import sys
import time

porta, demora = int(sys.argv[1]), float(sys.argv[2])
inicio = time.time()


class Pedido(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if time.time() - inicio < demora:
            codigo, tipo, corpo = 503, 'text/html', '<h1>a acordar</h1>'
        elif self.path == '/health':
            codigo, tipo, corpo = 200, 'text/plain', 'ok'
        else:
            codigo, tipo, corpo = 200, 'text/html; charset=utf-8', (
                '<meta name="viewport" content="width=device-width">'
                '<body style="background:#063;color:#fff;font:36px sans-serif;text-align:center">PAGINA DO SERVIDOR DE TESTE</body>')
        dados = corpo.encode()
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)


http.server.ThreadingHTTPServer(('127.0.0.1', porta), Pedido).serve_forever()

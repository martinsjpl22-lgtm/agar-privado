# Servidor de teste que imita o Render a acordar: responde 503 durante uns segundos e depois "ok".
import http.server
import sys
import time

porta, demora = int(sys.argv[1]), float(sys.argv[2])
# página que pede para entrar com a Google e mostra (e devolve ao servidor) o que a app lhe entregar
PAGINA_GOOGLE = '''<meta name="viewport" content="width=device-width">
<body style="background:#036;color:#fff;font:28px sans-serif;text-align:center">A ENTRAR COM GOOGLE...
<script>
addEventListener('hashchange', () => { const c = location.hash.split('=')[1]; document.body.textContent = 'CODIGO RECEBIDO: ' + c; fetch('/recebido?codigo=' + c); });
setTimeout(() => { location.href = '/api/google/inicio?desafio=teste'; }, 2000);
</script>'''
inicio = time.time()


class Pedido(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/api/google/inicio') and 'app=1' in self.path: # faz de Google e de retorno
            self.send_response(303)
            self.send_header('Location', 'fishio://google?codigo=CODIGO-de-teste_123')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        if time.time() - inicio < demora:
            codigo, tipo, corpo = 503, 'text/html', '<h1>a acordar</h1>'
        elif self.path == '/health':
            codigo, tipo, corpo = 200, 'text/plain', 'ok'
        elif self.path == '/google':
            codigo, tipo, corpo = 200, 'text/html; charset=utf-8', PAGINA_GOOGLE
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

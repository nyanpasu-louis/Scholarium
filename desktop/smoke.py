from http.server import HTTPServer, BaseHTTPRequestHandler
import json, threading, subprocess, tempfile
from pathlib import Path
from openpyxl import load_workbook

engine = Path(__file__).resolve().parents[1] / "dist/Scholarium/engine/python.exe"


def call(**data):
    output = subprocess.check_output([engine, "-B", "-X", "utf8", "-m", "src.desktop_worker"],
                                     input=json.dumps(data).encode(), timeout=60)
    return json.loads(output.decode().splitlines()[-1])


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(404 if self.path == "/missing" else 200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        body = """<html><body><article><h1>个人简介</h1><p>王老师，教授，博士生导师，长期从事计算机科学与技术、人工智能与自然语言处理方向的研究，主持多项科研项目，在国内外期刊发表论文多篇。</p>
        <p>电子邮箱：teacher@example.edu.cn</p></article></body></html>"""
        self.wfile.write((body if self.path == "/profile" else "<html><body>首页</body></html>").encode())


with HTTPServer(("127.0.0.1", 0), Handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    urls = "\n".join(f"http://127.0.0.1:{server.server_port}/{path}" for path in ["profile", "blank", "missing"])
    rows = call(urls_text=urls, timeout=5, retries=0, delay_min=0, delay_max=0,
                min_content_len=30, output_filename="teachers.xlsx")["rows"]
    server.shutdown()
print(rows)
assert [r[2] for r in rows] == ["", "主页无内容", "链接无效"]
assert "teacher@example.edu.cn" in rows[0][1]
with tempfile.TemporaryDirectory() as folder:
    output = Path(folder) / "测试.xlsx"
    assert call(rows=rows, path=str(output))["saved"]
    workbook = load_workbook(output)
    assert [[v or "" for v in row] for row in workbook.active.values] == rows
    workbook.close()
print("PASS")

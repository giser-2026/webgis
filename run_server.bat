@echo off
REM 直接使用系统 Python 启动静态服务器，避免 PowerShell/Conda 环境干扰
"C:\Users\30891\AppData\Local\Programs\Python\Python312\python.exe" -m http.server 8000
pause

PYTHON ?= python3
VENV    = .venv
PIP     = $(VENV)/bin/pip
PY      = $(VENV)/bin/python
CHROME  = /Applications/Google Chrome.app/Contents/MacOS/Google Chrome

.PHONY: demo setup test serve screenshots clean

## Run the end-to-end demo (stdlib only — no venv, no keys, no GPU needed)
demo:
	$(PYTHON) scripts/demo.py

## Create venv + install package with dev extras (needed for test/serve)
setup:
	$(PYTHON) -m venv $(VENV)
	$(PIP) install -e ".[dev]"

## Run the test suite (MRZ hero gate + pipeline + API + PII)
test:
	$(PY) -m pytest

## Serve the API + forensic console at http://127.0.0.1:8000
serve:
	$(VENV)/bin/uvicorn idverify.api.main:app --app-dir src --reload --port 8000

## Capture 1600x1000 screenshots of the console (frozen frame via ?screenshot=1)
screenshots:
	$(PYTHON) -m http.server 8741 --directory web & echo $$! > .http.pid; sleep 1; \
	"$(CHROME)" --headless --disable-gpu --hide-scrollbars --window-size=1600,1000 \
	  --screenshot=screenshots/console.png "http://127.0.0.1:8741/console.html?screenshot=1"; \
	"$(CHROME)" --headless --disable-gpu --hide-scrollbars --window-size=1600,1000 \
	  --screenshot=screenshots/fallback-rescue.png "http://127.0.0.1:8741/fallback.html?screenshot=1"; \
	kill `cat .http.pid`; rm -f .http.pid

clean:
	rm -rf $(VENV) .pytest_cache **/__pycache__

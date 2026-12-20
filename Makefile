SHELL := /bin/bash
BLOOD_REV := 543fb88ec255ab785ac9098b5693c81f5394a580
BLOOD := .build/bloodc-$(BLOOD_REV)
TM := .build/tm/thermite
TARGET := --target wasm32-unknown-unknown
OUT := dist/release
PUBLIC := $(OUT)/public
SERVER := $(OUT)/worker
SOURCES := $(shell find src -name '*.blood') package.blood
STAGE ?= production

.PHONY: setup build dev check test plan deploy status balance e2e cover

setup: $(BLOOD) $(TM) node_modules/.bin/wrangler

node_modules/.bin/wrangler: package-lock.json
	npm ci --no-fund --no-audit

$(BLOOD):
	mkdir -p .build
	git init -q .build/transfusion
	git -C .build/transfusion fetch -q --depth=1 https://github.com/AfkaraLP/transfusion $(BLOOD_REV)
	git -C .build/transfusion checkout -q --detach FETCH_HEAD
	TRANSFUSION_RUNTIME=0 cargo build --locked --release --jobs 2 --manifest-path .build/transfusion/Cargo.toml
	cp .build/transfusion/target/release/transfusion $@
	ln -sfn $(notdir $@) .build/bloodc

$(TM):
	mkdir -p .build/tm
	curl -fsSL https://github.com/anomalyco/thermite/releases/download/v0.0.4/thermite-linux-x64.tar.gz -o .build/tm/cli.tar.gz
	echo '2a3366a21dc91a5c4501e3aae9bf352f70c3776c6077547baad257bf5a34bd12  .build/tm/cli.tar.gz' | sha256sum --check
	tar -xzf .build/tm/cli.tar.gz -C .build/tm

$(PUBLIC)/game.wasm: $(SOURCES) $(BLOOD)
	mkdir -p $(PUBLIC)
	$(BLOOD) build game.start $(TARGET) -o $@

$(SERVER)/world.wasm: $(SOURCES) $(BLOOD)
	mkdir -p $(SERVER)
	$(BLOOD) build league.open $(TARGET) -o $@

build: node_modules/.bin/wrangler $(PUBLIC)/game.wasm $(SERVER)/world.wasm
	cp web/* $(PUBLIC)/
	mkdir -p $(PUBLIC)/notes
	cp assets/notes/*.mp3 $(PUBLIC)/notes/
	cp worker/*.js $(SERVER)/
	cp node_modules/@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2 $(PUBLIC)/nunito.woff2
	cat src/hex/LICENSE .build/transfusion/LICENSE node_modules/@fontsource-variable/nunito/LICENSE > $(PUBLIC)/licenses.txt

dev: build
	node_modules/.bin/wrangler dev --local --infer-origin-from-routes=false --port 8787

check: $(BLOOD)
	$(BLOOD) check
	$(BLOOD) test

test: check build .build/fixture.wasm
	node --test tests/*.test.mjs

.build/fixture.wasm: $(SOURCES) $(BLOOD)
	$(BLOOD) build examples.scenario $(TARGET) -o $@

e2e: build
	node tests/browser.mjs

cover: $(BLOOD)
	$(BLOOD) build cover.poster $(TARGET) -o .build/cover.wasm
	node scripts/cover.mjs

balance: $(BLOOD)
	$(BLOOD) build bonk.simulate $(TARGET) -o .build/pace.wasm
	node tests/balance.mjs

plan deploy: setup
	@$(TM) $(if $(filter plan,$@),plan,apply --yes) --stage "$(STAGE)"

status: $(TM)
	$(TM) status --stage "$(STAGE)"

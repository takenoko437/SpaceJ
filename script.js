(function () {
  "use strict";

  const ROWS = 5;
  const COLS = 6;
  const CELL = 90;

  // 常に黒く塗られている（クリック不可の）マス
  const BLACK_CELLS = new Set([
    "0,0", "1,5", "2,2", "2,4", "3,2", "4,2", "4,5"
  ]);

  // 真ん中のボタン（\）を、既に \ が置かれた状態でもう一度押すと
  // 「゛」が右上に表示されるようになる特殊マス（〇の部分）
  const SPECIAL_CELLS = new Set([
    "0,2", "0,3", "0,4",
    "1,0", "1,2", "1,3", "1,4",
    "2,0", "2,3",
    "3,0", "3,3", "3,4",
    "4,0", "4,3", "4,4"
  ]);

  // 起動時に黒く塗られていく順番（①→⑦）
  const INTRO_ORDER = [
    [0, 0], // ①
    [1, 5], // ②
    [2, 4], // ③
    [4, 2], // ④
    [4, 5], // ⑤
    [2, 2], // ⑥ (このマスだけ縮小アニメが入る)
    [3, 2]  // ⑦
  ];
  const SHRINK_INDEX = 5; // ⑥ = INTRO_ORDER[5]

  // クリア条件で参照するマス
  const MUST_PASS_NO_TICK = { r: 1, c: 4 }; // ●
  const MUST_PASS_TICK = { r: 4, c: 4 };    // ◎
  const REQUIRED_PATH_LENGTH = 17;

  // 入口：下から (4,0) へ上向きに進入
  const START = { r: 4, c: 0 };
  const START_DIR = { dr: -1, dc: 0 };
  // 出口：(3,5) を右向きに抜けたら成功
  const EXIT_CELL = { r: 3, c: 5 };
  const EXIT_DIR = { dr: 0, dc: 1 };

  function key(r, c) {
    return r + "," + c;
  }

  // ---------- 状態 ----------
  // mirrors[r][c] = { type: null | '/' | '\\', tick: boolean }
  const mirrors = [];
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      row.push({ type: null, tick: false });
    }
    mirrors.push(row);
  }

  let selected = null; // {r, c} or null

  // ---------- DOM構築 ----------
  const gridEl = document.getElementById("grid");
  const cellEls = [];

  for (let r = 0; r < ROWS; r++) {
    const rowEls = [];
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;

      const fill = document.createElement("div");
      fill.className = "fill";
      cell.appendChild(fill);

      const isBlack = BLACK_CELLS.has(key(r, c));

      if (!isBlack) {
        cell.classList.add("selectable");

        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", "0 0 90 90");
        svg.classList.add("mirror-svg");
        cell.appendChild(svg);

        const tick = document.createElementNS(svgNS, "svg");
        tick.setAttribute("viewBox", "0 0 40 40");
        tick.classList.add("tick-mark");
        tick.style.display = "none";
        tick.innerHTML =
          '<line x1="21" y1="8" x2="32" y2="19"></line>' +
          '<line x1="6" y1="23" x2="17" y2="34"></line>';
        cell.appendChild(tick);

        cell.addEventListener("click", () => onCellClick(r, c));
      }

      gridEl.appendChild(cell);
      rowEls.push(cell);
    }
    cellEls.push(rowEls);
  }

  // ---------- 起動時アニメーション ----------
  let introTimers = [];

  function playIntroAnimation() {
    introTimers.forEach((t) => clearTimeout(t));
    introTimers = [];

    INTRO_ORDER.forEach((coord, i) => {
      const [r, c] = coord;
      cellEls[r][c].classList.remove("filled", "shrink");
    });

    // 強制リフローでクラス除去を確定させてから再度アニメーション開始
    void gridEl.offsetWidth;

    INTRO_ORDER.forEach((coord, i) => {
      const [r, c] = coord;
      const t1 = setTimeout(() => {
        cellEls[r][c].classList.add("filled");
        if (i === SHRINK_INDEX) {
          const t2 = setTimeout(() => {
            cellEls[r][c].classList.add("shrink");
          }, 350);
          introTimers.push(t2);
        }
      }, i * 450 + 200);
      introTimers.push(t1);
    });
  }

  playIntroAnimation();

  // ---------- 選択 ----------
  function onCellClick(r, c) {
    if (selected && selected.r === r && selected.c === c) {
      // 同じマスをもう一度クリックしたら選択解除
      cellEls[r][c].classList.remove("selected");
      selected = null;
      return;
    }
    if (selected) {
      cellEls[selected.r][selected.c].classList.remove("selected");
    }
    selected = { r, c };
    cellEls[r][c].classList.add("selected");
  }

  // ---------- 鏡の描画 ----------
  function renderCellMirror(r, c) {
    const cellEl = cellEls[r][c];
    const svg = cellEl.querySelector(".mirror-svg");
    const tickEl = cellEl.querySelector(".tick-mark");
    const state = mirrors[r][c];

    svg.innerHTML = "";
    if (state.type === "/") {
      svg.innerHTML = '<line x1="18" y1="72" x2="72" y2="18"></line>';
    } else if (state.type === "\\") {
      svg.innerHTML = '<line x1="18" y1="18" x2="72" y2="72"></line>';
    }

    tickEl.style.display = state.tick ? "block" : "none";
  }

  // ---------- ボタン操作 ----------
  const btnReset = document.getElementById("btn-reset");
  const btnSlash = document.getElementById("btn-slash");
  const btnBackslash = document.getElementById("btn-backslash");
  const btnRemove = document.getElementById("btn-remove");

  btnReset.addEventListener("click", () => {
    // 鏡・゛をすべて初期化
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        mirrors[r][c].type = null;
        mirrors[r][c].tick = false;
        if (cellEls[r][c].classList.contains("selectable")) {
          renderCellMirror(r, c);
        }
      }
    }

    // 選択状態を解除
    if (selected) {
      cellEls[selected.r][selected.c].classList.remove("selected");
      selected = null;
    }

    // クリア演出・状態をリセット
    isCelebrating = false;
    wasCleared = false;
    resetClearVisuals();

    // 起動時アニメーションをやり直す
    playIntroAnimation();
  });

  btnSlash.addEventListener("click", () => {
    if (!selected) return;
    const { r, c } = selected;
    const state = mirrors[r][c];
    state.type = "/";
    state.tick = false;
    renderCellMirror(r, c);
    updateLaser();
  });

  btnBackslash.addEventListener("click", () => {
    if (!selected) return;
    const { r, c } = selected;
    const state = mirrors[r][c];
    const isSpecial = SPECIAL_CELLS.has(key(r, c));

    if (isSpecial) {
      // 特殊マス：「\ の鏡を置く」→「゛にする(鏡は外れる)」を交互にトグル
      // 鏡は置くか゛にするかのどちらか一方のみ
      if (state.type === "\\" && !state.tick) {
        state.type = null;
        state.tick = true;
      } else {
        state.type = "\\";
        state.tick = false;
      }
    } else {
      // 通常マス：既に \ が置かれていれば何もしない
      if (state.type !== "\\") {
        state.type = "\\";
      }
      state.tick = false;
    }
    renderCellMirror(r, c);
    updateLaser();
  });

  btnRemove.addEventListener("click", () => {
    if (!selected) return;
    const { r, c } = selected;
    const state = mirrors[r][c];
    state.type = null;
    state.tick = false;
    renderCellMirror(r, c);
    updateLaser();
  });

  // ---------- レーザーの反射計算 ----------
  function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
  }

  function isBlack(r, c) {
    return BLACK_CELLS.has(key(r, c));
  }

  function reflect(dir, type) {
    const { dr, dc } = dir;
    if (type === "/") {
      if (dr === 0 && dc === 1) return { dr: -1, dc: 0 };
      if (dr === 0 && dc === -1) return { dr: 1, dc: 0 };
      if (dr === -1 && dc === 0) return { dr: 0, dc: 1 };
      if (dr === 1 && dc === 0) return { dr: 0, dc: -1 };
    } else if (type === "\\") {
      if (dr === 0 && dc === 1) return { dr: 1, dc: 0 };
      if (dr === 0 && dc === -1) return { dr: -1, dc: 0 };
      if (dr === -1 && dc === 0) return { dr: 0, dc: -1 };
      if (dr === 1 && dc === 0) return { dr: 0, dc: 1 };
    }
    return dir;
  }

  // 下にはみ出した際、ボタンの鏡として振る舞う列（\ボタンは列3、/ボタンは列4）
  const BUTTON_MIRROR_COL = { 3: "\\", 4: "/" };

  function traceLaser() {
    let cur = { r: START.r, c: START.c };
    let dir = { dr: START_DIR.dr, dc: START_DIR.dc };
    const path = [{ r: cur.r, c: cur.c }];
    const drawPath = [{ r: cur.r, c: cur.c, virtual: false }];

    const startMirror = mirrors[cur.r][cur.c];
    if (startMirror.type) dir = reflect(dir, startMirror.type);

    let success = false;
    let exitPoint = null; // 盤外に出た場合の方向つき終端(描画用)
    let steps = 0;
    const MAX_STEPS = 400;

    while (steps < MAX_STEPS) {
      steps++;
      const nr = cur.r + dir.dr;
      const nc = cur.c + dir.dc;

      if (nr === ROWS) {
        // グリッド下端からはみ出す＝ボタン列にぶつかる
        const btnType = BUTTON_MIRROR_COL[nc];
        if (btnType) {
          // ボタンの鏡で反射。通過マス数には数えない。
          cur = { r: nr, c: nc };
          drawPath.push({ r: nr, c: nc, virtual: true });
          dir = reflect(dir, btnType);
          continue;
        } else {
          // 鏡ではないボタン(または範囲外)にぶつかって停止
          exitPoint = {
            x: nc * CELL + CELL / 2,
            y: ROWS * CELL + 40
          };
          break;
        }
      }

      if (!inBounds(nr, nc)) {
        if (
          cur.r === EXIT_CELL.r &&
          cur.c === EXIT_CELL.c &&
          dir.dr === EXIT_DIR.dr &&
          dir.dc === EXIT_DIR.dc
        ) {
          success = true;
        }
        exitPoint = {
          x: cur.c * CELL + CELL / 2 + dir.dc * CELL,
          y: cur.r * CELL + CELL / 2 + dir.dr * CELL
        };
        break;
      }

      if (isBlack(nr, nc)) {
        // 黒マスにぶつかって停止（外へは出ない）
        break;
      }

      cur = { r: nr, c: nc };
      path.push({ r: cur.r, c: cur.c });
      drawPath.push({ r: cur.r, c: cur.c, virtual: false });

      const m = mirrors[cur.r][cur.c];
      if (m.type) dir = reflect(dir, m.type);
    }

    return { path, drawPath, success, exitPoint };
  }

  // ---------- レーザー経路（座標列）の組み立て ----------
  // 通常プレイ中はレーザーそのものを描画しない。内部判定にのみ使用する。
  const laserSvg = document.getElementById("laser-svg");

  function buildPoints(result) {
    const points = [];

    // 入口の外側の点（下矢印側）
    const startOuter = {
      x: START.c * CELL + CELL / 2 - START_DIR.dc * CELL,
      y: START.r * CELL + CELL / 2 - START_DIR.dr * CELL
    };
    points.push(startOuter);

    result.drawPath.forEach((p) => {
      if (p.virtual) {
        points.push({ x: p.c * CELL + CELL / 2, y: ROWS * CELL + 40 });
      } else {
        points.push({ x: p.c * CELL + CELL / 2, y: p.r * CELL + CELL / 2 });
      }
    });

    if (result.exitPoint) {
      points.push(result.exitPoint);
    }

    return points;
  }

  // ---------- クリア判定 ----------
  const clearImg = document.getElementById("clear-img");

  function checkClear(result) {
    if (!result.success) return false;
    if (result.path.length !== REQUIRED_PATH_LENGTH) return false;

    const hasCell = (target) =>
      result.path.some((p) => p.r === target.r && p.c === target.c);

    if (!hasCell(MUST_PASS_NO_TICK)) return false;
    if (!hasCell(MUST_PASS_TICK)) return false;

    const tickAt = (r, c) => mirrors[r][c].tick === true;

    if (tickAt(MUST_PASS_TICK.r, MUST_PASS_TICK.c) !== true) return false;
    if (tickAt(MUST_PASS_NO_TICK.r, MUST_PASS_NO_TICK.c) !== false) return false;

    return true;
  }

  // ---------- クリア演出（レーザーが実際に流れるアニメーション → 画像フェードイン） ----------
  const LASER_DRAW_DURATION = 1200; // レーザーが端から端まで流れる時間(ms)

  let isCelebrating = false;
  let wasCleared = false;

  function playClearAnimation(result) {
    isCelebrating = true;
    laserSvg.innerHTML = "";

    const points = buildPoints(result);
    const svgNS = "http://www.w3.org/2000/svg";
    const polyline = document.createElementNS(svgNS, "polyline");
    polyline.setAttribute(
      "points",
      points.map((p) => p.x + "," + p.y).join(" ")
    );
    polyline.classList.add("laser-beam");
    laserSvg.appendChild(polyline);

    const length = polyline.getTotalLength();
    polyline.style.strokeDasharray = String(length);
    polyline.style.strokeDashoffset = String(length);
    // 強制リフロー後にアニメーション開始
    polyline.getBoundingClientRect();
    polyline.style.transition =
      "stroke-dashoffset " + LASER_DRAW_DURATION + "ms linear";

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        polyline.style.strokeDashoffset = "0";
      });
    });

    setTimeout(() => {
      clearImg.classList.add("show");
      isCelebrating = false;
    }, LASER_DRAW_DURATION + 100);
  }

  function resetClearVisuals() {
    laserSvg.innerHTML = "";
    clearImg.classList.remove("show");
  }

  function updateLaser() {
    const result = traceLaser();
    const cleared = checkClear(result);

    if (cleared) {
      if (!wasCleared && !isCelebrating) {
        playClearAnimation(result);
      }
    } else {
      if (!isCelebrating) {
        resetClearVisuals();
      }
    }

    wasCleared = cleared;
  }

  // 初期判定（この時点ではクリアしていないはず）
  updateLaser();
})();

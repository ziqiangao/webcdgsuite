voffset = 0 // pixels offset up
hoffset = 0 // pixels offset left

dispatcheg = undefined
const BORDER_ENABLE = 0
const canvas = document.getElementById('cdg');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
ctx.globalCompositeOperation = 'copy'; // non-destructive default

function resizeCanvas() {
    const aspectRatio = canvas.width / canvas.height;
    const parent = canvas.parentElement;
    const parentWidth = parent.clientWidth;
    const parentHeight = parent.clientHeight;

    if (parentWidth / parentHeight > aspectRatio) {
        canvas.style.height = `${parentHeight}px`;
        canvas.style.width = `${parentHeight * aspectRatio}px`;
    } else {
        canvas.style.width = `${parentWidth}px`;
        canvas.style.height = `${parentWidth / aspectRatio}px`;
    }
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();


// constants
const CELL = 4;
const GRID_W = 300;
const GRID_H = 216;

// palette: create 16 independent [r,g,b] arrays (0..15 expected)
let palette = Array.from({ length: 16 }, () => [0, 0, 0]);

// border palette index for background
let border = 0;

// bgopacity: 16 numeric values (0..63 expected)
let bgopacity = Array.from({ length: 16 }, () => 0);

// vram: GRID_H rows of GRID_W indices
const vram = [];
for (let y = 0; y < GRID_H; y++) vram.push(Array(GRID_W).fill(0));

function componentTo255(c) {
    const n = Math.max(0, Math.min(15, Number(c) || 0));
    return n * 17; // 0..15 -> 0..255 (17*15 = 255)
}



function drawPixel(x, y, col) {
    ctx.clearRect(x * CELL, y * CELL, CELL, CELL);
    ctx.fillStyle = col;
    ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
}

function fillBackground(col) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

const imgData = ctx.createImageData(GRID_W, GRID_H);

// create offscreen once
const off = document.createElement('canvas');
off.width = GRID_W;
off.height = GRID_H;
const offCtx = off.getContext('2d');
const offImgData = offCtx.createImageData(GRID_W, GRID_H);

function repaint() {
    const data = offImgData.data;
    for (let y = 0; y < GRID_H; y++) {
        for (let x = 0; x < GRID_W; x++) {
            const p = vram[y][x] | 0;
            const base = (y * GRID_W + x) * 4;
            data[base] = componentTo255(palette[p][0]);         // R
            data[base + 1] = componentTo255(palette[p][1]);         // G
            data[base + 2] = componentTo255(palette[p][2]);         // B
            data[base + 3] = Math.round((1 - (bgopacity[p] || 0) / 64) * 255); // A
        }
    }

    offCtx.putImageData(offImgData, 0, 0);

    // scale the small offscreen to the visible canvas (fills 1200x864 internal size)
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, -hoffset * CELL, -voffset * CELL, canvas.width, canvas.height);

}



// horizontal scroll (dir: -1 left, 1 right)
function scrollh(dir, fill, svram = 1) {
    if (svram & 1) {
        if (dir === -1) {
            for (let i = 0; i < GRID_H; i++) {
                vram[i].push(vram[i].shift());
                if (fill !== undefined) vram[i][GRID_W - 1] = fill;
            }
        } else if (dir === 1) {
            for (let i = 0; i < GRID_H; i++) {
                vram[i].unshift(vram[i].pop());
                if (fill !== undefined) vram[i][0] = fill;
            }
        }
    }
    if (svram & 2) {
        if (dir === -1) {
            for (let i = 0; i < GRID_H; i++) {
                vram2[i].push(vram2[i].shift());
                if (fill !== undefined) vram2[i][GRID_W - 1] = fill;
            }
        } else if (dir === 1) {
            for (let i = 0; i < GRID_H; i++) {
                vram2[i].unshift(vram2[i].pop());
                if (fill !== undefined) vram2[i][0] = fill;
            }
        }
    }

}

// vertical scroll (dir: -1 up, 1 down)
function scrollv(dir, fill, svram = 1) {
    if (svram & 1) {
        if (dir === -1) {
            vram.push(vram.shift());
            if (fill !== undefined) vram[GRID_H - 1].fill(fill);
        } else if (dir === 1) {
            vram.unshift(vram.pop());
            if (fill !== undefined) vram[0].fill(fill);
        }
    }
    if (svram & 2) {
        if (dir === -1) {
            vram2.push(vram2.shift());
            if (fill !== undefined) vram2[GRID_H - 1].fill(fill);
        } else if (dir === 1) {
            vram2.unshift(vram2.pop());
            if (fill !== undefined) vram2[0].fill(fill);
        }
    }

}


// fixed cdg_scroll: use h parameter for horizontal direction
function cdg_scroll(h, v, hoff = 0, voff = 0, fill) {
    hoffset = hoff
    voffset = voff

    if (h) { // h is direction (1 or 2): treat 2 as -1
        h = (h === 2) ? -1 : h; for (let i = 0; i < 6; i++) scrollh(h, fill);
    }
    // vertical scroll block 
    if (v) {
        v = (v === 2) ? -1 : v; for (let i = 0; i < 12; i++) scrollv(v, fill);
    }

    // single repaint after all modifications
    repaint();
}

// fast non-drawing setpixel — only update vram
function setpixel(x, y, pal) {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return;
    const p = Math.max(0, Math.min(15, pal | 0));
    vram[y][x] = p;
}

function getpixel(x, y) {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return 0;
    return vram[y][x];
}

function cdg_setpalettelow(col0, col1, col2, col3, col4, col5, col6, col7) {
    palette[0] = col0; palette[1] = col1; palette[2] = col2; palette[3] = col3;
    palette[4] = col4; palette[5] = col5; palette[6] = col6; palette[7] = col7;
    repaint()
}

function cdg_setpalettehigh(col8, col9, col10, col11, col12, col13, col14, col15) {
    palette[8] = col8; palette[9] = col9; palette[10] = col10; palette[11] = col11;
    palette[12] = col12; palette[13] = col13; palette[14] = col14; palette[15] = col15;
    repaint()
}

function cdg_settransparency(t0, t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11, t12, t13, t14, t15) {
    bgopacity[0] = Number(t0) || 0;
    bgopacity[1] = Number(t1) || 0;
    bgopacity[2] = Number(t2) || 0;
    bgopacity[3] = Number(t3) || 0;
    bgopacity[4] = Number(t4) || 0;
    bgopacity[5] = Number(t5) || 0;
    bgopacity[6] = Number(t6) || 0;
    bgopacity[7] = Number(t7) || 0;
    bgopacity[8] = Number(t8) || 0;
    bgopacity[9] = Number(t9) || 0;
    bgopacity[10] = Number(t10) || 0;
    bgopacity[11] = Number(t11) || 0;
    bgopacity[12] = Number(t12) || 0;
    bgopacity[13] = Number(t13) || 0;
    bgopacity[14] = Number(t14) || 0;
    bgopacity[15] = Number(t15) || 0;
    repaint()
}

function cdg_tile(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            setpixel(x * 6 + j, y * 12 + i, cc);
        }
    }
    repaint(); // repaint once after all pixels set
}

function cdg_tilexor(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            const cb = getpixel(x * 6 + j, y * 12 + i) ^ cc;
            setpixel(x * 6 + j, y * 12 + i, cb);
        }
    }
    repaint();
}


function cdg_presetmen(col) {
    for (let y = 0; y < GRID_H; y++) {
        vram[y].fill(col);
    }
    voffset = 0
    hoffset = 0
    repaint()
}


function cdg_presetborder(col) {
    border = col
    repaint()
}

function lastSixBitsToArray(byte) {
    const bits = [];
    for (let i = 5; i >= 0; i--) { // start from most significant of last 6 bits
        bits.push((byte >> i) & 1);
    }
    return bits;
}

function parsePaletteBytes(c, startIndex) {
    const cols = [];
    for (let i = 0; i < 8; i++) {
        const j = startIndex + i * 2;
        const hi = (c[j] & 0x3F) || 0;    // mask PQ bits off, default 0
        const lo = (c[j + 1] & 0x3F) || 0;

        const r = (hi & 0x3C) >> 2;
        const g = ((hi & 0x03) << 2) | ((lo & 0x30) >> 4);
        const b = lo & 0x0F;

        // ensure integers 0..15
        cols.push([r & 0x0F, g & 0x0F, b & 0x0F]);
    }
    return cols;
}

function parseCommand(c) {
    if (c[0] == 0x09) {
        switch (c[1]) {
            case 1:
                if (c[5] == 0) cdg_presetmen(c[4])
                break
            case 2:
                cdg_presetborder(c[4])
                break
            case 6:
                temp = []
                for (let i = 8; i < 20; i++) {
                    temp.push(...lastSixBitsToArray(c[i]))
                }
                cdg_tile(c[7], c[6], c[4] & 15, c[5] & 15, temp)
                break
            case 20:
                cdg_scroll((c[5] & 48) >> 4, (c[6] & 48) >> 4, c[5] & 0b111, c[6] & 0b1111, c[4] & 0b1111)
                break
            case 24:
                cdg_scroll((c[5] & 48) >> 4, (c[6] & 48) >> 4, c[5] & 0b111, c[6] & 0b1111)
                break
            case 30:
                cdg_setpalettelow(...parsePaletteBytes(c, 4));
                break;
            case 31:
                cdg_setpalettehigh(...parsePaletteBytes(c, 4));
                break;
            case 38:
                temp = []
                for (let i = 8; i < 20; i++) {
                    temp.push(...lastSixBitsToArray(c[i]))
                }
                cdg_tilexor(c[7], c[6], c[4] & 15, c[5] & 15, temp)
                break
            case 28:
                temp = []
                for (i = 0; i < 16; i++) {
                    temp.push(c[i + 4])
                }
                cdg_settransparency(...temp);
        }
    }
    if (c[0] == 0x0A) {
        if (dispatcheg) {
            dispatcheg(c)
        }
    }
}

Buffer = []

function runCommands() {
    for (let i = 0; i < Buffer.length; i++) {
        parseCommand(Buffer[i]);
    }
    Buffer = [];
}

function loop() {
    runCommands();

}
setInterval(loop, 1000 / 300)

function addcommands(c) {
    if (Array.isArray(c)) {
        Buffer.push(...c);
    } else {
        console.error("Input is not an array");
    }
}
document.addEventListener('keydown', function (event) {
    if (event.key === 'f' || event.key === 'F') {
        if (!document.fullscreenElement) {
            cdg.parentElement.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    }
});

window.onbeforeunload = function () {
    window.parent.postMessage("close")
};

window.addEventListener("message", (e) => {
    message = e.data;
    console.log(e.data, "got");
    addcommands(e.data)
});


voffset2 = 0 // pixels offset up
hoffset2 = 0 // pixels offset left
oneplanestate = false

let palette2 = Array.from({ length: 16 }, () => [0, 0, 0]);
let palette256 = Array.from({ length: 256 }, () => [0, 0, 0]);
let palette256Upper = Array.from({ length: 256 }, () => [0, 0, 0]);

// ---------- correct 6-bit -> 0..255 conversion ----------
function componentTo255_6bit(c) {
    const n = Math.max(0, Math.min(63, Number(c) || 0));
    return Math.round(n * 255 / 63);
}

let vram2 = []
for (let y = 0; y < GRID_H; y++) vram2.push(Array(GRID_W).fill(0));

let dm = 1 // 0, both displays, vram2 is upper, vram is lower, 1, vram only, 2, vram2 only, 3, both displays additive blend mode
let wm = 1 // 0, none, 1, vram, 2, vram2, 3, both
let border2 = 0;


palette2 = Array.from({ length: 256 }, () => [0, 0, 0]);
let eightbitcols = Array.from({ length: 256 }, () => [0, 0, 0]);

function repaint() {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const data = offImgData.data;

    // Handle blend mode separately
    if (dm === 3) {
        // Draw vram
        offCtx.clearRect(0, 0, GRID_W, GRID_H);
        for (let y = 0; y < GRID_H; y++) {
            for (let x = 0; x < GRID_W; x++) {
                const p = vram[y][x] | 0;
                const base = (y * GRID_W + x) * 4;
                data[base] = componentTo255(Math.min(palette[p][0], 15));
                data[base + 1] = componentTo255(Math.min(palette[p][1], 15));
                data[base + 2] = componentTo255(Math.min(palette[p][2], 15));
                data[base + 3] = 255;
            }
        }
        offCtx.putImageData(offImgData, 0, 0);
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(off, -hoffset * CELL, -voffset * CELL, canvas.width, canvas.height);

        // Draw vram2 blended additively
        offCtx.clearRect(0, 0, GRID_W, GRID_H);
        for (let y = 0; y < GRID_H; y++) {
            for (let x = 0; x < GRID_W; x++) {
                const p2 = vram2[y][x] | 0;
                const base = (y * GRID_W + x) * 4;
                data[base] = componentTo255(Math.min(palette2[p2][0], 15));
                data[base + 1] = componentTo255(Math.min(palette2[p2][1], 15));
                data[base + 2] = componentTo255(Math.min(palette2[p2][2], 15));
                data[base + 3] = 255;
            }
        }
        offCtx.putImageData(offImgData, 0, 0);
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(off, -hoffset2 * CELL, -voffset2 * CELL, canvas.width, canvas.height);
        return;
    }

    ctx.globalCompositeOperation = 'copy';
    for (let y = 0; y < GRID_H; y++) {
        for (let x = 0; x < GRID_W; x++) {
            const p = vram[y][x] | 0;
            const p2 = vram2[y][x] | 0;
            const base = (y * GRID_W + x) * 4;
            switch (dm) {
                case 1:
                    data[base] = componentTo255(palette[p][0]);
                    data[base + 1] = componentTo255(palette[p][1]);
                    data[base + 2] = componentTo255(palette[p][2]);
                    data[base + 3] = 255;

                    break;
                case 2:
                    data[base] = componentTo255(palette2[p2][0]);
                    data[base + 1] = componentTo255(palette2[p2][1]);
                    data[base + 2] = componentTo255(palette2[p2][2]);
                    data[base + 3] = 255;
                    break;
                case 0:
                    const idx = (p2 << 4) | p; // lower=vram, upper=vram2
                    data[base] = componentTo255_6bit((palette256[idx][0] << 2) | palette256Upper[idx][0]);
                    data[base + 1] = componentTo255_6bit((palette256[idx][1] << 2) | palette256Upper[idx][1]);
                    data[base + 2] = componentTo255_6bit((palette256[idx][2] << 2) | palette256Upper[idx][2]);
                    data[base + 3] = 255;
                    break;
            }
        }
    }
    offCtx.putImageData(offImgData, 0, 0);
    if (wm == 2) {
        ctx.drawImage(off, -hoffset2 * CELL, -voffset2 * CELL, canvas.width, canvas.height);
    } else {
        ctx.drawImage(off, -hoffset * CELL, -voffset * CELL, canvas.width, canvas.height);
    }

}

function setpixel(x, y, pal, svram = 1) {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return;
    const p = Math.max(0, Math.min(15, pal | 0));
    if (svram & 1) {
        vram[y][x] = p;
    } if (svram & 2) {
        vram2[y][x] = p;
    }
}

function getpixel(x, y, svram = 1) {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return 0;
    if (svram & 1) {
        return vram[y][x];
    } if (svram & 2) {
        return vram2[y][x];
    }
}

function cdg_tile(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            setpixel(x * 6 + j, y * 12 + i, cc, wm);
        }
    }
    repaint(); // repaint once after all pixels set
}

function cdg_tilexor(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            const cb = getpixel(x * 6 + j, y * 12 + i, wm) ^ cc;
            setpixel(x * 6 + j, y * 12 + i, cb, wm);
        }
    }
    repaint();
}

function cdg_scroll(h, v, hoff = 0, voff = 0, fill) {
    if (wm & 1) {
        hoffset = hoff
        voffset = voff
    } if (wm & 2) {
        hoffset2 = hoff
        voffset2 = voff
    }

    if (h) { // h is direction (1 or 2): treat 2 as -1
        h = (h === 2) ? -1 : h; for (let i = 0; i < 6; i++) scrollh(h, fill, wm);
    }
    // vertical scroll block 
    if (v) {
        v = (v === 2) ? -1 : v; for (let i = 0; i < 12; i++) scrollv(v, fill, wm);
    }

    // single repaint after all modifications
    repaint();
}

function cdg_presetmen(col) {
    for (let y = 0; y < GRID_H; y++) {
        if (wm & 1) {
            vram[y].fill(col);
            voffset = 0
            hoffset = 0
        }
        if (wm & 2) {
            vram2[y].fill(col);
            voffset2 = 0
            hoffset2 = 0
        }
    }

    repaint()
}


function cdg_presetborder(col) {
    if (wm & 1) {
        border = col
    }
    if (wm & 2) {
        border2 = col
    }
    repaint()
}

function cdeg_memctrl(d, w) {
    oneplanestate = (d == 0 && (w == 1 || w == 3))
    dm = d
    wm = w
}

function cdeg_tile(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            setpixel(x * 6 + j, y * 12 + i, cc, 2);
        }
    }
    repaint(); // repaint once after all pixels set
}

function cdeg_tilexor(x, y, c0, c1, bmp) {
    for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 6; j++) {
            const cc = (bmp[i * 6 + j]) == 1 ? c1 : c0;
            const cb = getpixel(x * 6 + j, y * 12 + i, 2) ^ cc;
            setpixel(x * 6 + j, y * 12 + i, cb, 2);
        }
    }
    repaint();
}

function cdeg_paletteupper(set, col0, col1, col2, col3, col4, col5, col6, col7, col8, col9, col10, col11, col12, col13, col14, col15) {
    // place 8 colours starting at index = set * 8
    const base = (Number(set) || 0) * 16;
    palette256Upper[base + 0] = col0;
    palette256Upper[base + 1] = col1;
    palette256Upper[base + 2] = col2;
    palette256Upper[base + 3] = col3;
    palette256Upper[base + 5] = col5;
    palette256Upper[base + 4] = col4;
    palette256Upper[base + 6] = col6;
    palette256Upper[base + 7] = col7;
    palette256Upper[base + 8] = col8;
    palette256Upper[base + 9] = col9;
    palette256Upper[base + 10] = col10;
    palette256Upper[base + 11] = col11;
    palette256Upper[base + 12] = col12;
    palette256Upper[base + 13] = col13;
    palette256Upper[base + 14] = col14;
    palette256Upper[base + 15] = col15;
    repaint();
}

function cdg_setpalettelow(col0, col1, col2, col3, col4, col5, col6, col7) {
    if (wm & 1) {
        palette[0] = col0; palette[1] = col1; palette[2] = col2; palette[3] = col3;
        palette[4] = col4; palette[5] = col5; palette[6] = col6; palette[7] = col7;
    }
    if (wm & 2) {
        palette2[0] = col0; palette2[1] = col1; palette2[2] = col2; palette2[3] = col3;
        palette2[4] = col4; palette2[5] = col5; palette2[6] = col6; palette2[7] = col7;
    }

    repaint()
}

function cdg_setpalettehigh(col8, col9, col10, col11, col12, col13, col14, col15) {
    if (wm & 1) {
        palette[8] = col8; palette[9] = col9; palette[10] = col10; palette[11] = col11;
        palette[12] = col12; palette[13] = col13; palette[14] = col14; palette[15] = col15;
    }
    if (wm & 2) {
        palette2[8] = col8; palette2[9] = col9; palette2[10] = col10; palette2[11] = col11;
        palette2[12] = col12; palette2[13] = col13; palette2[14] = col14; palette2[15] = col15;
    }

    repaint()
}


function cdeg_palette(set, col0, col1, col2, col3, col4, col5, col6, col7) {
    // place 8 colours starting at index = set * 8
    const base = (Number(set) || 0) * 8;
    palette256[base + 0] = col0;
    palette256[base + 1] = col1;
    palette256[base + 2] = col2;
    palette256[base + 3] = col3;
    palette256[base + 5] = col5;
    palette256[base + 4] = col4;
    palette256[base + 6] = col6;
    palette256[base + 7] = col7;
    repaint();
}

function dispatcheg(c) {
    if (c[1] >= 16) {
        if (c[1] >= 48) {
            temp = []
            for (let i = 0; i < 16; i++) {
                temp.push([(c[i + 4] >> 0) & 3, (c[i + 4] >> 2) & 3, (c[i + 4] >> 4) & 3]);
            }
            cdeg_paletteupper(c[1] - 48, ...temp)
        } else {
            cdeg_palette(c[1] - 16, ...parsePaletteBytes(c, 4))
        }
    }
    switch (c[1]) {
        case 3:
            cdeg_memctrl((c[4] >> 2) & 3, c[4] & 3)
            console.log((c[4] >> 2) & 3, c[4] & 3)
            break
        case 6:
            if (oneplanestate) {
                temp = []
                for (let i = 8; i < 20; i++) {
                    temp.push(...lastSixBitsToArray(c[i]))
                }
                cdeg_tile(c[7], c[6], c[4] & 15, c[5] & 15, temp)

            }
            break
        case 14:
            if (oneplanestate) {
                temp = []
                for (let i = 8; i < 20; i++) {
                    temp.push(...lastSixBitsToArray(c[i]))
                }
                cdeg_tilexor(c[7], c[6], c[4] & 15, c[5] & 15, temp)

            }
            break
    }
}
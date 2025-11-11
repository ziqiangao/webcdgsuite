const COPY_FONT = 0
const XOR_FONT = 1


function getProminentColors(pixels) {
    const counts = {};

    // Count occurrences, ignoring transparent index
    for (let i = 0; i < pixels.length; i++) {
        const color = pixels[i];
        counts[color] = (counts[color] || 0) + 1;
    }

    // Convert to array and sort by frequency descending
    const entries = Object.entries(counts);
    entries.sort((a, b) => b[1] - a[1]); // b[1]-a[1] → most frequent first

    // Return just the colour indices
    return entries.map(e => Number(e[0]));
}

function numbercols(arr = []) {
    // Create a Set to s
    // tore unique elements
    const uniqueSet = new Set(arr);

    // Return the size of the Set, 
    // which represents the count of unique elements
    return uniqueSet.size;
}

function createtilecommand(cmd, col0, col1, pix = []) {
    return [cmd, col0, col1, pix]
}

function getfontcommands(target = Array(72).fill(0), highlight = false) {
    numcols = numbercols(target)
    promcols = getProminentColors(target)
    commands = []
    let col0
    let col1
    let col2
    let col3
    let copyPix
    let xorPix

    switch (numcols) {

        case 1:
            col0 = promcols[0]
            commands.push(createtilecommand(COPY_FONT, 0, col0, Array(72).fill(1)))
            break
        case 2:
            col0 = promcols[0]
            col1 = promcols[1]
            const pix = []
            for (let i = 0; i < 72; i++) {
                pix.push(target[i] == col1 ? 1 : 0)
            }
            commands.push(createtilecommand(COPY_FONT, col0, col1, pix))
            break
        case 3:
            col0 = promcols[0]; // most frequent
            col1 = promcols[1]; // second
            col2 = promcols[2]; // third

            copyPix = [];
            for (let i = 0; i < 72; i++) {
                copyPix.push(target[i] !== col0 ? 1 : 0); // OR col1 & col2
            }
            commands.push(createtilecommand(COPY_FONT, col0, col1, copyPix));

            xorPix = [];
            for (let i = 0; i < 72; i++) {
                xorPix.push(target[i] === col2 ? 1 : 0); // isolate col2
            }
            commands.push(createtilecommand(XOR_FONT, 0x00, col1 ^ col2, xorPix));
            break;
        case 4:
            col0 = promcols[0]  // most frequent
            col1 = promcols[1]  // second most frequent
            col2 = promcols[2]  // third
            col3 = promcols[3]  // fourth

            copyPix = []
            for (let i = 0; i < 72; i++) {
                copyPix.push(target[i] !== col0 ? 1 : 0)
            }
            commands.push(createtilecommand(COPY_FONT, col0, col1, copyPix))
            // XOR for col2
            const xorPix2 = []
            for (let i = 0; i < 72; i++) {
                xorPix2.push(target[i] === col2 ? 1 : 0)
            }
            commands.push(createtilecommand(XOR_FONT, 0x00, col1 ^ col2, xorPix2))

            // XOR for col3
            const xorPix3 = []
            for (let i = 0; i < 72; i++) {
                xorPix3.push(target[i] === col3 ? 1 : 0)
            }
            commands.push(createtilecommand(XOR_FONT, 0x00, col1 ^ col3, xorPix3))
            break
        default:
            // More than 4 colours → bit-plane approach
            // First, compute which bits are used in the colours
            let orAll = 0;
            let andAll = 0xF; // Assuming 4-bit colours 0-15
            for (let i = 0; i < target.length; i++) {
                const c = target[i] & 0xF;
                orAll |= c;
                andAll &= c;
            }
            let usedBits = orAll ^ andAll; // bits that need explicit drawing

            // For each bit (3 → 0)
            for (let bit = 3; bit >= 0; bit--) {
                if (!(usedBits & (1 << bit))) continue; // skip bits always 0 or 1

                const pix = [];
                for (let i = 0; i < 72; i++) {
                    pix.push((target[i] >> bit) & 1);
                }

                if (bit === 3) {
                    // First pass → COPY_FONT
                    // col0 = 0 (base), col1 = OR of this bit
                    commands.push(createtilecommand(COPY_FONT, 0, 1 << bit, pix));
                } else {
                    // Subsequent passes → XOR_FONT
                    commands.push(createtilecommand(XOR_FONT, 0, 1 << bit, pix));
                }
            }

    }
}
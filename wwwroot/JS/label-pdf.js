const SHEET_WIDTH = 1024;
const SHEET_HEIGHT = 768;
const COLUMNS = 4;
const ROWS = 8;
const LABELS_PER_SHEET = COLUMNS * ROWS;
const LABEL_LEFT = 60;
const LABEL_TOP = 88;
const LABEL_WIDTH = 210;
const LABEL_HEIGHT = 62;
const COLUMN_GAP = 17;
const ROW_GAP = 17;
const OUTPUT_SCALE = 3;

document.addEventListener("click", async event => {
    const button = event.target.closest("#exportLabels");
    if (!button || button.disabled) {
        return;
    }

    const status = document.querySelector("#labelExportStatus");
    status.textContent = "";

    try {
        const stocks = JSON.parse(button.dataset.stocks);
        const copies = Number(button.dataset.copies);
        const result = await downloadLabelImages(stocks, copies);
        status.textContent = result;
    } catch (error) {
        status.textContent = `Labels could not be exported: ${error.message}`;
    }
});

export async function downloadLabelImages(stocks, copies) {
    if (!Array.isArray(stocks) || stocks.length === 0) {
        throw new Error("Add at least one stock to the cart first.");
    }
    if (!Number.isInteger(copies) || copies < 1 || copies > 999) {
        throw new Error("Choose between 1 and 999 copies per label.");
    }

    const labelCount = stocks.length * copies;
    const sheetCount = Math.ceil(labelCount / LABELS_PER_SHEET);
    const files = [];
    for (let sheetIndex = 0; sheetIndex < sheetCount; sheetIndex++) {
        const firstLabelIndex = sheetIndex * LABELS_PER_SHEET;
        const labelsOnSheet = Math.min(
            LABELS_PER_SHEET,
            labelCount - firstLabelIndex);
        const blob = await renderSheet(stocks, copies, firstLabelIndex, labelsOnSheet);
        files.push({
            name: `stock-labels-${String(sheetIndex + 1).padStart(2, "0")}.png`,
            blob
        });
    }

    if (files.length === 1) {
        triggerDownload(files[0].blob, files[0].name);
        return `Downloaded ${labelCount} label${labelCount === 1 ? "" : "s"} as an image.`;
    }

    const archive = await createZip(files);
    triggerDownload(archive, "stock-labels-images.zip");
    return `Downloaded ${labelCount} labels across ${files.length} images in a ZIP folder.`;
}

async function renderSheet(stocks, copies, firstLabelIndex, labelsOnSheet) {
    const canvas = document.createElement("canvas");
    canvas.width = SHEET_WIDTH * OUTPUT_SCALE;
    canvas.height = SHEET_HEIGHT * OUTPUT_SCALE;
    const context = canvas.getContext("2d");
    if (!context) {
        throw new Error("This browser could not create the label image.");
    }

    context.scale(OUTPUT_SCALE, OUTPUT_SCALE);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, SHEET_WIDTH, SHEET_HEIGHT);

    const now = new Date();
    const printDate = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0")
    ].join("-");
    for (let cellIndex = 0; cellIndex < labelsOnSheet; cellIndex++) {
        const overallIndex = firstLabelIndex + cellIndex;
        const stock = stocks[Math.floor(overallIndex / copies) % stocks.length];
        const column = cellIndex % COLUMNS;
        const row = Math.floor(cellIndex / COLUMNS);
        const x = LABEL_LEFT + column * (LABEL_WIDTH + COLUMN_GAP);
        const y = LABEL_TOP + row * (LABEL_HEIGHT + ROW_GAP);
        drawLabel(context, stock, printDate, x, y);
    }

    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => {
            if (blob) {
                resolve(blob);
            } else {
                reject(new Error("The browser could not encode the label image."));
            }
        }, "image/png");
    });
}

function drawLabel(context, stock, printDate, x, y) {
    const right = x + LABEL_WIDTH;
    const bottom = y + LABEL_HEIGHT;
    context.strokeStyle = "#111";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(x, y + 18);
    context.lineTo(x, y);
    context.lineTo(right, y);
    context.lineTo(right, y + 18);
    context.moveTo(x, bottom - 18);
    context.lineTo(x, bottom);
    context.lineTo(right, bottom);
    context.lineTo(right, bottom - 18);
    context.stroke();

    context.fillStyle = "#111";
    context.textAlign = "left";
    context.textBaseline = "alphabetic";
    context.font = "12px Arial, sans-serif";
    context.fillText(fitText(context, stock.label, LABEL_WIDTH - 14), x + 7, y + 13);
    context.font = "7px Arial, sans-serif";
    context.fillText(
        fitText(context, stock.genotype, LABEL_WIDTH - 14),
        x + 7,
        y + 30);
    context.font = "6px Arial, sans-serif";
    context.fillText(printDate, x + 7, bottom - 4);

    if (stock.identifier) {
        context.textAlign = "right";
        context.font = "bold 16px Arial, sans-serif";
        context.fillText(
            fitText(context, stock.identifier, LABEL_WIDTH - 14),
            right - 7,
            bottom - 4);
    }
}

function fitText(context, value, maxWidth) {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    if (context.measureText(text).width <= maxWidth) {
        return text;
    }

    let shortened = text;
    while (shortened.length > 1 &&
        context.measureText(`${shortened}…`).width > maxWidth) {
        shortened = shortened.slice(0, -1);
    }
    return `${shortened}…`;
}

function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function createZip(files) {
    const encoder = new TextEncoder();
    const entries = [];
    const centralDirectory = [];
    let offset = 0;

    for (const file of files) {
        const name = encoder.encode(file.name);
        const data = new Uint8Array(await file.blob.arrayBuffer());
        const checksum = crc32(data);
        const localHeader = zipHeader(30 + name.length);
        const localView = new DataView(localHeader.buffer);
        localView.setUint32(0, 0x04034b50, true);
        localView.setUint16(4, 20, true);
        localView.setUint16(6, 0x0800, true);
        localView.setUint16(8, 0, true);
        localView.setUint32(14, checksum, true);
        localView.setUint32(18, data.length, true);
        localView.setUint32(22, data.length, true);
        localView.setUint16(26, name.length, true);
        localHeader.set(name, 30);
        entries.push(localHeader, data);

        const directoryEntry = zipHeader(46 + name.length);
        const directoryView = new DataView(directoryEntry.buffer);
        directoryView.setUint32(0, 0x02014b50, true);
        directoryView.setUint16(4, 20, true);
        directoryView.setUint16(6, 20, true);
        directoryView.setUint16(8, 0x0800, true);
        directoryView.setUint16(10, 0, true);
        directoryView.setUint32(16, checksum, true);
        directoryView.setUint32(20, data.length, true);
        directoryView.setUint32(24, data.length, true);
        directoryView.setUint16(28, name.length, true);
        directoryView.setUint32(42, offset, true);
        directoryEntry.set(name, 46);
        centralDirectory.push(directoryEntry);
        offset += localHeader.length + data.length;
    }

    const centralLength = centralDirectory.reduce((size, entry) => size + entry.length, 0);
    const endRecord = zipHeader(22);
    const endView = new DataView(endRecord.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralLength, true);
    endView.setUint32(16, offset, true);
    return new Blob([...entries, ...centralDirectory, endRecord], {
        type: "application/zip"
    });
}

function zipHeader(length) {
    return new Uint8Array(length);
}

function crc32(data) {
    let checksum = 0xffffffff;
    for (const byte of data) {
        checksum ^= byte;
        for (let bit = 0; bit < 8; bit++) {
            checksum = (checksum >>> 1) ^ (0xedb88320 & -(checksum & 1));
        }
    }
    return (checksum ^ 0xffffffff) >>> 0;
}

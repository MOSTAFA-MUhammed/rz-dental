/** @OnlyCurrentDoc */

const RZ_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

function onOpen() {
  rzAddProductImagesMenu_();
}

function rzAddProductImagesMenu_() {
  SpreadsheetApp.getUi().createMenu('📷 صور المنتجات')
    .addItem('رفع صورة', 'rzOpenProductImageUploader')
    .addToUi();
}

function rzOpenProductImageUploader() {
  SpreadsheetApp.getUi().showSidebar(
    HtmlService.createHtmlOutput(RZ_IMAGE_SIDEBAR).setTitle('رفع صور المنتجات'),
  );
}

function rzProductImageColumns_(sheet) {
  const lastColumn = sheet.getLastColumn();
  const headers = lastColumn
    ? sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0].map(
      (header) => header.trim().toLowerCase(),
    )
    : [];
  const columns = {
    id: headers.indexOf('id') + 1,
    name: headers.indexOf('name') + 1,
    size: headers.indexOf('size') + 1,
    image: headers.indexOf('image') + 1,
  };
  if (!columns.name || !columns.image) {
    throw new Error('افتح تاب منتجات فيه عمود name وعمود image.');
  }
  return columns;
}

function rzReadProductImageTarget_(sheet, row, columns) {
  if (row < 2 || row > sheet.getLastRow()) {
    throw new Error('اختار صف فيه منتج الأول.');
  }
  const id = columns.id ? sheet.getRange(row, columns.id).getDisplayValue().trim() : '';
  const name = sheet.getRange(row, columns.name).getDisplayValue().trim();
  if (!name) throw new Error('اختار صف فيه منتج الأول.');

  const size = columns.size ? sheet.getRange(row, columns.size).getDisplayValue().trim() : '';
  const cell = sheet.getRange(row, columns.image);
  if (!cell.canEdit()) throw new Error('خلية الصورة محمية وحسابك معندوش صلاحية يعدّلها.');
  return {
    sheetId: sheet.getSheetId(),
    tab: sheet.getName(),
    row,
    name,
    version: JSON.stringify([id, name, size, cell.getFormula(), cell.getDisplayValue()]),
    hasImage: !cell.isBlank(),
  };
}

function rzGetProductImageTarget() {
  const cell = SpreadsheetApp.getActiveSpreadsheet().getCurrentCell();
  if (!cell) throw new Error('اختار صف المنتج في الشيت الأول.');
  const sheet = cell.getSheet();
  return rzReadProductImageTarget_(sheet, cell.getRow(), rzProductImageColumns_(sheet));
}

function rzCheckProductImageTarget_(spreadsheet, target, replace) {
  const sheet = spreadsheet.getSheetById(target.sheetId);
  if (!sheet) throw new Error('تاب المنتج اتغير. اختار الصف من جديد.');
  const columns = rzProductImageColumns_(sheet);
  const current = rzReadProductImageTarget_(sheet, target.row, columns);
  if (current.version !== target.version || current.hasImage !== target.hasImage) {
    throw new Error('الصف أو الصورة اتغيروا. اختار الصف وحاول تاني.');
  }
  if (current.hasImage && replace !== true) {
    throw new Error('المنتج ده فيه صورة بالفعل. أكّد استبدالها الأول.');
  }
  return { sheet, columns };
}

function rzUploadProductImage(target, source, replace) {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  rzCheckProductImageTarget_(spreadsheet, target, replace);
  const url = rzUploadImageToCloudinary_(source);

  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    const { sheet, columns } = rzCheckProductImageTarget_(spreadsheet, target, replace);
    sheet.getRange(target.row, columns.image).setValue(url);
    SpreadsheetApp.flush();

    try {
      rzSelectNextProductWithoutImage_(spreadsheet, sheet, target.row, columns);
    } catch (error) {
      console.warn('Unable to select the next product row.');
    }
    return { name: target.name, url };
  } finally {
    lock.releaseLock();
  }
}

function rzSelectNextProductWithoutImage_(spreadsheet, sheet, row, columns) {
  const selection = spreadsheet.getCurrentCell();
  if (selection?.getSheet().getSheetId() !== sheet.getSheetId() || selection.getRow() !== row) {
    return;
  }

  const remaining = sheet.getLastRow() - row;
  if (!remaining) return;

  const names = sheet.getRange(row + 1, columns.name, remaining, 1).getDisplayValues();
  const imageRange = sheet.getRange(row + 1, columns.image, remaining, 1);
  const images = imageRange.getValues();
  const formulas = imageRange.getFormulas();
  const next = names.findIndex(([name], index) =>
    name.trim() && images[index][0] === '' && !formulas[index][0],
  );
  if (next >= 0) imageRange.getCell(next + 1, 1).activate();
}

function rzUploadImageToCloudinary_(source) {
  const config = PropertiesService.getScriptProperties();
  const cloud = config.getProperty('CLOUDINARY_CLOUD_NAME')?.trim() || 'dzgygtpm0';
  const apiKey = config.getProperty('CLOUDINARY_API_KEY')?.trim();
  const apiSecret = config.getProperty('CLOUDINARY_API_SECRET')?.trim();
  if (!apiKey || !apiSecret || !/^[a-z0-9_-]+$/i.test(cloud)) {
    throw new Error('ظبّط إعدادات Cloudinary في Script properties الأول.');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const allowedFormats = 'jpg,jpeg,png,webp,gif,avif,heic,heif,bmp,tif,tiff';
  const signedParams = 'allowed_formats=' + allowedFormats + '&timestamp=' + timestamp;
  const signature = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, signedParams + apiSecret)
    .map((byte) => (byte & 255).toString(16).padStart(2, '0'))
    .join('');
  const response = UrlFetchApp.fetch('https://api.cloudinary.com/v1_1/' + cloud + '/image/upload', {
    method: 'post',
    payload: {
      file: rzImageUploadFile_(source),
      allowed_formats: allowedFormats,
      api_key: apiKey,
      timestamp: String(timestamp),
      signature,
    },
    muteHttpExceptions: true,
  });
  let result;
  try {
    result = JSON.parse(response.getContentText());
  } catch (error) {
    throw new Error('Cloudinary رجّع رد غير متوقع. حاول تاني.');
  }

  const status = response.getResponseCode();
  if (status < 200 || status >= 300) {
    throw new Error('Cloudinary: ' + (result?.error?.message || 'الرفع فشل (' + status + ').'));
  }
  const prefix = 'https://res.cloudinary.com/' + cloud + '/image/upload/';
  if (typeof result?.secure_url !== 'string' || !result.secure_url.startsWith(prefix)) {
    throw new Error('Cloudinary مرجّعش رابط صورة صالح.');
  }
  return prefix + 'f_auto,q_auto/' + result.secure_url.slice(prefix.length);
}

function rzImageUploadFile_(source) {
  if (typeof source?.url === 'string' && /^https?:\/\/[^/\s]+(?:\/[^\s]*)?$/i.test(source.url)) {
    return source.url;
  }
  if (typeof source?.data !== 'string' || typeof source.name !== 'string') {
    throw new Error('اختار ملف صورة أو الصق لينك مباشر للصورة.');
  }

  const header = /^data:([\w.+/-]*);base64,/.exec(source.data);
  if (!header || (header[1] && !header[1].startsWith('image/') && header[1] !== 'application/octet-stream')) {
    throw new Error('اختار ملف صورة مدعوم.');
  }
  const encoded = source.data.slice(header[0].length);
  if (!encoded || encoded.length > Math.ceil(RZ_IMAGE_MAX_BYTES / 3) * 4) {
    throw new Error('اختار صورة حجمها أقل من أو يساوي 8 ميجابايت.');
  }
  const bytes = Utilities.base64Decode(encoded);
  if (bytes.length > RZ_IMAGE_MAX_BYTES) {
    throw new Error('اختار صورة حجمها أقل من أو يساوي 8 ميجابايت.');
  }
  return Utilities.newBlob(bytes, header[1] || 'application/octet-stream', source.name);
}

const RZ_IMAGE_SIDEBAR = String.raw`
<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <style>
    body { margin: 16px; font: 14px/1.65 Arial, sans-serif; color: #202124; }
    #drop { padding: 24px 12px; border: 2px dashed #638282; border-radius: 8px; text-align: center; }
    #drop:focus, #drop.dragover { outline: 2px solid #00766d; outline-offset: 2px; background: #eaf6f3; }
    button { font: inherit; padding: 5px 12px; cursor: pointer; }
    #choose { margin-top: 10px; }
    #status[data-error] { color: #a12027; }
  </style>
</head>
<body>
  <p>اختار صف المنتج في الشيت.</p>
  <div id="drop" tabindex="0">
    اسحب صورة هنا، أو الصق صورة أو لينك مباشر بـ Ctrl+V.
    <br><button type="button" id="choose">اختار صورة من الجهاز</button>
    <input type="file" id="file" accept="image/*" hidden>
  </div>
  <p id="status" role="status" aria-live="polite"></p>
  <div id="confirm" hidden>
    <button type="button" id="replace">استبدل الصورة</button>
    <button type="button" id="cancel">إلغاء</button>
  </div>
  <script>
    const byId = (id) => document.getElementById(id);
    const drop = byId('drop');
    const file = byId('file');
    const status = byId('status');
    const confirm = byId('confirm');
    const call = (method, ...args) => new Promise((resolve, reject) => {
      google.script.run.withSuccessHandler(resolve).withFailureHandler(reject)[method](...args);
    });
    let busy = false;
    let pending = null;

    function show(message, error = false) {
      status.textContent = message;
      status.toggleAttribute('data-error', error);
    }

    function setBusy(value) {
      busy = value;
      byId('choose').disabled = value;
    }

    function getSource(transfer) {
      return Array.from(transfer.files).find((item) => item.type.startsWith('image/')) ||
        transfer.files[0] ||
        (transfer.getData('text/uri-list').split(/\r?\n/).find((line) => /^https?:/i.test(line)) ||
          transfer.getData('text/plain')).trim();
    }

    function readFile(source) {
      if (typeof source === 'string') return Promise.resolve({ url: source });
      if (source.size > 8 * 1024 * 1024) {
        throw new Error('اختار صورة حجمها أقل من أو يساوي 8 ميجابايت.');
      }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve({ data: reader.result, name: source.name });
        reader.onerror = () => reject(new Error('تعذّرت قراءة الملف. اختاره مرة تانية.'));
        reader.readAsDataURL(source);
      });
    }

    async function upload(target, source, replace) {
      show('جاري رفع الصورة لـ ' + target.name + '…');
      const result = await call('rzUploadProductImage', target, await readFile(source), replace);
      show('اتحفظت صورة ' + result.name + '.');
    }

    async function start(source) {
      if (busy || pending) return;
      if (!source || (typeof source === 'string' && !/^https?:\/\/\S+$/i.test(source))) {
        show('اختار ملف صورة أو الصق لينك مباشر يبدأ بـ https:// أو http://.', true);
        return;
      }
      setBusy(true);
      show('جاري قراءة صف المنتج…');
      try {
        const target = await call('rzGetProductImageTarget');
        if (target.hasImage) {
          pending = { target, source };
          show('فيه صورة لـ ' + target.name + ' (' + target.tab + '، صف ' + target.row + ').');
          confirm.hidden = false;
          byId('cancel').focus();
        } else {
          await upload(target, source, false);
        }
      } catch (error) {
        show(error.message || 'حصل خطأ أثناء الرفع.', true);
      } finally {
        setBusy(false);
        if (!pending) drop.focus();
      }
    }

    byId('replace').addEventListener('click', async () => {
      const { target, source } = pending;
      pending = null;
      confirm.hidden = true;
      setBusy(true);
      try {
        await upload(target, source, true);
      } catch (error) {
        show(error.message || 'حصل خطأ أثناء الرفع.', true);
      } finally {
        setBusy(false);
        drop.focus();
      }
    });

    byId('cancel').addEventListener('click', () => {
      pending = null;
      confirm.hidden = true;
      show('تم إلغاء الاستبدال.');
      drop.focus();
    });

    byId('choose').addEventListener('click', () => { if (!pending) file.click(); });
    file.addEventListener('change', () => {
      if (file.files[0]) start(file.files[0]);
      file.value = '';
    });
    document.addEventListener('paste', (event) => {
      event.preventDefault();
      start(getSource(event.clipboardData));
    });
    document.addEventListener('dragover', (event) => {
      event.preventDefault();
      drop.classList.add('dragover');
    });
    document.addEventListener('dragleave', (event) => {
      if (!event.relatedTarget) drop.classList.remove('dragover');
    });
    document.addEventListener('drop', (event) => {
      event.preventDefault();
      drop.classList.remove('dragover');
      start(getSource(event.dataTransfer));
    });
  </script>
</body>
</html>`;

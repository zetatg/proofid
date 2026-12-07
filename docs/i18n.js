// Russian translation. Translates the page as it renders (text and a few attributes), so the
// checking code stays in English and identical to the Python CLI. Toggle: the RU/EN button.
const KEY = "proofid.lang";
let lang = "en";
try { lang = localStorage.getItem(KEY) === "ru" ? "ru" : "en"; } catch { /* private mode */ }

const plural = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };

const EXACT = {
  // header, footer, static page
  "ProofID: is this file what it claims to be?": "ProofID: тот ли это файл, за который себя выдаёт?",
  "forensic desk": "экспертный стол", "Verify": "Проверка", "Sign": "Подпись", "Registry": "Реестр",
  "Darkroom": "Тёмная", "Paper": "Светлая", "Switch between paper and darkroom": "Светлая или тёмная тема",
  "Is this file what it claims to be?": "Тот ли это файл, за который он себя выдаёт?",
  "Drop a photo or a PDF. ProofID reads its Content Credentials and digital signatures, looks for editing traces in the metadata and the pixels, and checks the public registry. Nothing is uploaded.":
    "Перетащите фото или PDF. ProofID читает Content Credentials и цифровые подписи, ищет следы редактирования в метаданных и пикселях и сверяется с открытым реестром. Ничего никуда не загружается.",
  "Drop the evidence here": "Перетащите улику сюда",
  "JPEG, PNG, WebP, HEIC or PDF. Add its": "JPEG, PNG, WebP, HEIC или PDF. Если есть", "file too, if you have one.": "файл, добавьте и его.",
  "Choose a file": "Выбрать файл", "Or open a sample case": "Или откройте пример",
  "Sign your own files": "Подписывайте свои файлы", "Make a": "Создайте",
  "for a photo, a diploma or any file. Anyone can then check that the file is exactly the one you signed, and that you signed it. Your key stays in this browser.":
    "для фото, диплома или любого файла. Любой сможет проверить, что это ровно тот файл, который вы подписали, и что подписали именно вы. Ключ остаётся в этом браузере.",
  "Public registry": "Открытый реестр",
  "Proofs published by the people who run this page. Every file you verify is looked up here automatically. To add yours, sign a file, then run":
    "Пруфы, опубликованные владельцами этой страницы. Каждый проверяемый файл автоматически ищется здесь. Чтобы добавить свой, подпишите файл и выполните",
  "in the repository and push.": "в репозитории, затем сделайте push.",
  "Search by name, signer or SHA-256": "Поиск по имени, подписанту или SHA-256",
  "ProofID 1.0 · runs entirely in your browser ·": "ProofID 1.0 · работает целиком в браузере ·", "source": "исходный код",
  "A verdict is evidence, not a ruling. Read the reasons.": "Вердикт — это улика, а не приговор. Читайте причины.",
  // samples
  "Camera photo with Content Credentials": "Фото с камеры с Content Credentials", "Photo in the public registry": "Фото из открытого реестра",
  "Signed diploma (PDF)": "Подписанный диплом (PDF)", "Credentials, then edited": "Подписано, потом изменено", "Signed PDF, then changed": "Подписанный PDF, потом изменён",
  "AI image with credentials": "ИИ-картинка с Content Credentials", "Stable Diffusion PNG": "PNG из Stable Diffusion",
  "Photoshopped and cropped": "Фотошоп и кадрирование", "Cloned patch": "Клонированный участок", "PDF changed after signing": "PDF изменён после подписи",
  // toasts
  "Couldn't load that sample": "Не удалось загрузить пример", "That .proof file isn't valid JSON": "Этот .proof не является корректным JSON",
  "Nothing to check": "Нечего проверять", "Type the name that should appear on your proofs": "Введите имя, которое будет стоять на ваших пруфах",
  "Key created. Export a locked backup": "Ключ создан. Сохраните зашифрованную копию", "Not a .proofkey file": "Это не файл .proofkey",
  "Key unlocked": "Ключ разблокирован", "wrong passphrase": "неверная парольная фраза", "this key is locked: give the passphrase": "ключ зашифрован: введите парольную фразу",
  "Use a passphrase of at least 8 characters": "Парольная фраза должна быть не короче 8 символов", "Create or import a key first": "Сначала создайте или импортируйте ключ",
  "Copied": "Скопировано",
  "Forget this key in this browser? Without a backup you can't sign as this key again.": "Удалить ключ из этого браузера? Без резервной копии подписывать этим ключом больше не получится.",
  // verdict
  "VERIFIED": "ПОДТВЕРЖДЕНО", "ALTERED": "ИЗМЕНЕНО", "AI-GENERATED": "СОЗДАНО ИИ", "SUSPICIOUS": "ПОДОЗРИТЕЛЬНО", "UNSIGNED": "БЕЗ ПОДПИСИ",
  "Signed, and unchanged since it was signed": "Подписан и не менялся после подписания", "Changed after it was signed": "Изменён после подписания",
  "Marked as made by AI": "Помечен как созданный ИИ", "No valid signature, and signs of editing": "Нет действующей подписи, есть следы редактирования",
  "Nothing here can vouch for this file": "Ничто не подтверждает этот файл", "Signed, but with warnings": "Подписан, но есть предупреждения",
  "A valid signature covers this exact file. Who signed it is in the reasons below.": "Действующая подпись покрывает именно этот файл. Кто подписал — в причинах ниже.",
  "A signature or proof exists, but the file no longer matches it.": "Подпись или пруф есть, но файл им больше не соответствует.",
  "The file itself says an AI generator made it.": "Сам файл сообщает, что его создал ИИ-генератор.",
  "Nothing vouches for this file, and some traces point to editing.": "Ничто не подтверждает файл, и некоторые следы указывают на редактирование.",
  "No credentials, signature or proof. That's normal for most files: it just means nothing here can vouch for it.": "Нет ни Content Credentials, ни подписи, ни пруфа. Для большинства файлов это нормально: просто подтвердить его нечем.",
  "A valid signature is here, but something else needs a look.": "Действующая подпись есть, но кое-что стоит проверить.",
  "Scanning pixels for cloned areas": "Ищем клонированные участки",
  // reasons with fixed wording
  "The .proof file is damaged or forged: its signature does not check out": "Файл .proof повреждён или подделан: его подпись не сходится",
  "Content Credentials are present but their signature is broken": "Content Credentials есть, но их подпись недействительна",
  "The image was changed after its Content Credentials were signed": "Изображение изменили после подписания Content Credentials",
  "Content Credentials don't cover the image data": "Content Credentials не покрывают данные изображения",
  "The Content Credentials say this was generated by AI": "Content Credentials сообщают, что это создано ИИ",
  "The signer's name comes from their certificate. ProofID does not check it against an official trust list": "Имя подписанта взято из его сертификата. ProofID не сверяет его с официальным списком доверия",
  "The embedded thumbnail has a different shape from the image: it was cropped after capture, and the thumbnail may still show the original": "Встроенная миниатюра другой формы, чем изображение: его обрезали после съёмки, и миниатюра может показывать оригинал",
  "No camera metadata. Normal for screenshots, messenger downloads and exports; it neither proves nor disproves anything": "Нет метаданных камеры. Это обычно для скриншотов, файлов из мессенджеров и экспорта; это ничего не доказывает и не опровергает",
  // case file
  "Original": "Оригинал", "Error levels": "Уровни ошибок", "Clone map": "Карта клонов", "Hidden thumbnail": "Скрытая миниатюра", "SOURCE": "ИСТОЧНИК", "COPY": "КОПИЯ",
  "Error levels: bright areas changed more when re-saved. Edges and fine texture are always bright; look for a patch that glows differently from similar surroundings.": "Уровни ошибок: яркие места сильнее меняются при пересохранении. Края и мелкая текстура всегда яркие; ищите участок, который светится иначе, чем похожее окружение.",
  "The dashed boxes mark an area that appears twice in the image.": "Пунктирные рамки отмечают участок, который встречается на изображении дважды.",
  "The preview the camera stored inside the file. If it shows more than the photo, the photo was cropped.": "Превью, которое камера сохранила внутри файла. Если на нём видно больше, чем на фото, фото обрезали.",
  "Content Credentials": "Content Credentials", "Digital signatures": "Цифровые подписи", "Metadata": "Метаданные", "Pixel analysis": "Анализ пикселей",
  "Proofs and registry": "Пруфы и реестр", "Fingerprint": "Отпечаток",
  "none": "нет", "scanning": "сканирование", "skipped": "пропущено", "clone found": "найден клон", "nothing found": "ничего не найдено", "PNG text": "текст PNG",
  ".proof given": ".proof приложен",
  "No Content Credentials (C2PA) in this file. Most photos don't have them yet. Some newer cameras and phones, and editors like Adobe Photoshop, add them. Social networks often strip them on upload.":
    "В файле нет Content Credentials (C2PA). У большинства фото их пока нет. Их добавляют некоторые новые камеры и телефоны и редакторы вроде Adobe Photoshop. Соцсети часто удаляют их при загрузке.",
  "signature valid": "подпись верна", "signature broken": "подпись нарушена", "signature unsupported": "подпись не проверяется", "signature missing": "подписи нет",
  "image unchanged": "изображение не менялось", "image changed": "изображение изменено", "image not covered": "изображение не покрыто", "AI-generated": "создано ИИ",
  "Status": "Статус", "Signed by": "Подписал", "Issued by": "Выдан", "Certificate": "Сертификат", "Algorithm": "Алгоритм", "Made with": "Создано в",
  "Title": "Название", "History": "История", "Ingredients": "Исходники", "Author": "Автор", "Statements": "Утверждения", "Timestamp": "Метка времени",
  "no certificate": "нет сертификата", "yes (not checked)": "есть (не проверялась)", "by": "—",
  "created": "создано", "edited": "отредактировано", "converted": "конвертировано", "opened": "открыто", "placed": "вставлено", "cropped": "обрезано",
  "resized": "изменён размер", "published": "опубликовано", "filtered": "применён фильтр", "color_adjustments": "цветокоррекция", "drawing": "рисование",
  "ProofID checks the signature and the hashes. It doesn't check the signer against the official C2PA trust list, so read who signed it.":
    "ProofID проверяет подпись и хеши, но не сверяет подписанта с официальным списком доверия C2PA, поэтому посмотрите, кто подписал.",
  "This PDF has no digital signatures. A scanned stamp or a drawn signature on the page is only a picture and proves nothing by itself.":
    "В этом PDF нет цифровых подписей. Отсканированная печать или нарисованная подпись на странице — просто картинка и сама по себе ничего не доказывает.",
  "content intact": "содержимое не менялось", "content changed": "содержимое изменено", "content unknown": "содержимое не проверено",
  "GOST: check with NCALayer": "ГОСТ: проверьте в NCALayer", "can't check": "не проверить",
  "Signer": "Подписант", "Reason": "Причина", "Location": "Место", "Date": "Дата", "Chain": "Цепочка", "Cert at signing": "Сертификат при подписании",
  "Format": "Формат", "Covers": "Покрывает", "Error": "Ошибка", "← signed by": "← подписан", "incomplete: the issuer is not in the file": "неполная: издателя нет в файле",
  "not valid": "недействителен", "valid": "действителен", "the whole file": "весь файл",
  "The signer's name comes from their certificate. Kazakh eGov (NCA) signatures use GOST, which browsers can't check: ProofID tells you when that's the case.":
    "Имя подписанта взято из его сертификата. Подписи eGov (НУЦ РК) используют ГОСТ, который браузер проверить не может: ProofID об этом предупредит.",
  "Pixels": "Пиксели", "JPEG quality": "Качество JPEG", "XMP tool": "Программа (XMP)", "XMP history": "История (XMP)", "XMP sources": "Источники (XMP)", "Source type": "Тип источника",
  "No EXIF or XMP metadata.": "Нет метаданных EXIF или XMP.",
  "Camera make": "Производитель", "Model": "Модель", "Software": "Программа", "Modified": "Изменён", "Taken": "Снят", "Time zone": "Часовой пояс", "Lens": "Объектив",
  "Body serial": "Серийный номер", "Lens serial": "Серийный номер объектива", "Owner": "Владелец", "Artist": "Автор", "Computer": "Компьютер", "Copyright": "Авторское право",
  "Image ID": "ID изображения", "Recorded width": "Записанная ширина", "Recorded height": "Записанная высота", "Latitude": "Широта", "Longitude": "Долгота",
  "Altitude (m)": "Высота (м)", "Facing (°)": "Направление (°)", "GPS time": "Время GPS", "Thumbnail": "Миниатюра",
  "Looking for cloned areas": "Ищем клонированные участки", "Not run.": "Не запускался.",
  "This browser can't decode the image, so the pixel checks were skipped": "Браузер не может декодировать это изображение, поэтому проверка пикселей пропущена",
  "Clone search": "Поиск клонов", "Scanned at": "Разрешение анализа", "found": "найден", "none found": "не найдено", "JPEG only": "только для JPEG",
  "Clone search finds a patch copied inside the same picture. It misses smooth areas like sky, and it can't see a patch pasted from another photo. Error levels are shown, not judged: they mislead too often to decide anything alone.":
    "Поиск клонов находит участок, скопированный внутри того же снимка. Он не видит гладкие области вроде неба и вставки из другого фото. Уровни ошибок только показываются, без вывода: сами по себе они слишком часто вводят в заблуждение.",
  "Proof": "Пруф", "Key": "Ключ", "Signed at": "Подписано", "For file": "Для файла", "Note": "Заметка",
  "same file": "тот же файл", "different file": "другой файл", "registered signer": "зарегистрированный подписант", "unknown key": "неизвестный ключ",
  "No": "Ни одного файла", "was dropped with this file, and the public registry has no entry for its fingerprint.": "не приложено к этому файлу, и в открытом реестре нет записи для его отпечатка.",
  "was dropped with this file, and the public registry has no entry for its fingerprint. (The registry couldn't be loaded.)": "не приложено к этому файлу, и в открытом реестре нет записи для его отпечатка. (Реестр не загрузился.)",
  "Name": "Имя", "Size": "Размер", "Type": "Тип", "Download report (JSON)": "Скачать отчёт (JSON)", "Print case file": "Распечатать дело",
  // sign
  "Your key": "Ваш ключ", "This browser can't make Ed25519 signatures. Use a recent Chrome, Edge, Firefox or Safari, or the": "Этот браузер не умеет делать подписи Ed25519. Используйте свежий Chrome, Edge, Firefox или Safari либо",
  "command line.": "в командной строке.",
  "Make a signing key once. Your name goes on every proof you sign.": "Создайте ключ один раз. Ваше имя будет на каждом подписанном пруфе.",
  "Name on your proofs": "Имя на ваших пруфах", "e.g. Akylbek Turmakov": "например, Акылбек Турмаков", "Create key": "Создать ключ", "or": "или",
  "Import a .proofkey": "Импортировать .proofkey", "Passphrase for this key": "Парольная фраза ключа", "Unlock": "Разблокировать",
  "Stored in this browser only. Export a locked copy to keep it safe or to use it with the command line.": "Хранится только в этом браузере. Экспортируйте зашифрованную копию, чтобы не потерять ключ или пользоваться им в командной строке.",
  "Passphrase for the backup": "Парольная фраза для копии", "at least 8 characters": "не короче 8 символов", "Export locked key": "Экспортировать ключ", "Forget key": "Удалить ключ",
  "Sign a file": "Подписать файл",
  "Your proof records the file's SHA-256 fingerprint, your name and the time. The file itself never leaves your computer.": "Пруф содержит отпечаток SHA-256 файла, ваше имя и время. Сам файл не покидает ваш компьютер.",
  "Note (optional, public)": "Заметка (необязательно, публичная)", "e.g. Original photo, taken in Almaty": "например, Оригинал, снято в Алматы",
  "Drop files to sign, or click to choose": "Перетащите файлы для подписи или нажмите, чтобы выбрать",
  "Download again": "Скачать ещё раз", "Copy proof JSON": "Скопировать JSON пруфа", "Verify it now": "Проверить сейчас",
  "To publish: put the .proof in your clone of this repository and run": "Чтобы опубликовать: положите .proof в свою копию этого репозитория и выполните",
  ", then commit and push. Anyone who drops this exact file on the Verify page will see your name.": ", затем commit и push. Любой, кто перетащит этот файл на страницу проверки, увидит ваше имя.",
  // registry
  "The registry file (registry/registry.json) couldn't be loaded.": "Не удалось загрузить файл реестра (registry/registry.json).",
  "File": "Файл", "Signed": "Подписан", "broken": "нарушена", "Unregistered keys": "Незарегистрированные ключи", "No matches.": "Ничего не найдено.", "The registry is empty.": "Реестр пуст.",
};

const TAG = String.raw`(Signature \d+ \(.+\)|The signature by .+)`;
const tag = (t) => t.replace(/^Signature (\d+) \((.+)\)$/, "Подпись $1 ($2)").replace(/^The signature by (.+)$/, "Подпись «$1»");
const PATTERNS = [
  [/^Examining (.+)$/, (m) => `Изучаем ${m[1]}`],
  [/^Couldn't read this file: (.+)$/, (m) => `Не удалось прочитать файл: ${m[1]}`],
  [/^Now add the file this proof is for \((.+)\)$/, (m) => `Теперь добавьте файл, для которого этот пруф (${m[1]})`],
  [/^Checked (.+)\. Drop the others one at a time$/, (m) => `Проверен ${m[1]}. Остальные перетаскивайте по одному`],
  [/^Exhibit ([A-H])$/, (m) => `Улика ${m[1]}`],
  [/^Case ([0-9a-f]{8})$/, (m) => `Дело ${m[1]}`],
  [/^key ([0-9a-f]{16})$/, (m) => `ключ ${m[1]}`],
  [/^(\d+) files?$/, (m) => `${m[1]} ${plural(+m[1], "файл", "файла", "файлов")}`],
  [/^(\d+) signatures?$/, (m) => `${m[1]} ${plural(+m[1], "подпись", "подписи", "подписей")}`],
  [/^(\d+) registry match$/, (m) => `совпадений в реестре: ${m[1]}`],
  [/^Signature (\d+)$/, (m) => `Подпись ${m[1]}`],
  [/^signature (\w+)$/, (m) => `подпись: ${m[1]}`],
  [/^(\d+) statement\(s\) altered$/, (m) => `изменено утверждений: ${m[1]}`],
  [/^(\d+) B added later$/, (m) => `добавлено ${m[1]} Б`],
  [/^at (.+)$/, (m) => `в ${m[1]}`],
  [/^(\S+) to (\S+)(, self-signed)?$/, (m) => `с ${m[1]} по ${m[2]}${m[3] ? ", самоподписанный" : ""}`],
  [/^(\d+) intact(?:, (\d+) altered)?$/, (m) => `целых: ${m[1]}${m[2] ? `, изменено: ${m[2]}` : ""}`],
  [/^the file up to byte (\d+)$/, (m) => `файл до байта ${m[1]}`],
  [/^about (\d+) \(standard libjpeg tables\)$/, (m) => `около ${m[1]} (стандартные таблицы libjpeg)`],
  [/^about (\d+) \(custom tables, typical of cameras\)$/, (m) => `около ${m[1]} (собственные таблицы, как у камер)`],
  [/^(\d+) document\(s\)$/, (m) => `документов: ${m[1]}`],
  [/^The thumbnail stored inside the file( \(.+\))?\. Editors often forget to update it\.$/, (m) => `Миниатюра, сохранённая внутри файла${m[1] || ""}. Редакторы часто забывают её обновить.`],
  [/^a (\d+×\d+) area at (\d+,\d+) repeats at (\d+,\d+) \((\d+) matching blocks\)$/, (m) => `участок ${m[1]} в точке ${m[2]} повторяется в ${m[3]} (совпавших блоков: ${m[4]})`],
  [/^([\d,.\s  ]+) textured blocks compared$/, (m) => `сравнено текстурных блоков: ${m[1]}`],
  [/^average ([\d.]+), (\d+) cell\(s\) far above it\. Open the Error levels view to judge by eye\.$/, (m) => `в среднем ${m[1]}, ячеек намного выше среднего: ${m[2]}. Откройте «Уровни ошибок» и оцените на глаз.`],
  [/^(.+) \(([\d,.\s  ]+) bytes\)$/, (m) => `${m[1]} (${m[2]} байт)`],
  [/^Signed as (.+) at (\S+)\. Share it next to the file, or publish it in the registry\.$/, (m) => `Подписано как ${m[1]} в ${m[2]}. Передавайте его вместе с файлом или опубликуйте в реестре.`],
  // verdict reasons
  [/^This is not the file (.+) signed: its fingerprint is different$/, (m) => `Это не тот файл, который подписал(а) ${m[1]}: отпечаток другой`],
  [/^Matches the \.proof signed by (.+) \(key (\w+)\) on (\S+)$/, (m) => `Совпадает с .proof, подписанным ${m[1]} (ключ ${m[2]}) ${m[3]}`],
  [/^A registry entry for this file has a broken signature \(claims to be (.+)\)$/, (m) => `У записи в реестре для этого файла нарушена подпись (выдаёт себя за ${m[1]})`],
  [/^Listed in the public registry: signed by (.+) on (\S+)$/, (m) => `Есть в открытом реестре: подписал(а) ${m[1]} ${m[2]}`],
  [/^In the registry under a key that is not a registered signer \((.+), (\w+)\)$/, (m) => `Есть в реестре, но под ключом незарегистрированного подписанта (${m[1]}, ${m[2]})`],
  [/^Content Credentials use a signature this tool can't check \((.+)\)$/, (m) => `Content Credentials подписаны алгоритмом, который здесь не проверить (${m[1]})`],
  [/^(\d+) credential statement\(s\) were altered$/, (m) => `Изменено утверждений в Content Credentials: ${m[1]}`],
  [/^Content Credentials signed by (.+?)(?:, issued by (.+))?$/, (m) => `Content Credentials подписаны: ${m[1]}${m[2] ? `, сертификат выдан: ${m[2]}` : ""}`],
  [/^The Content Credentials say this was generated by AI \((.+)\)$/, (m) => `Content Credentials сообщают, что это создано ИИ (${m[1]})`],
  [new RegExp(`^${TAG}: the signed content was changed afterwards$`), (m) => `${tag(m[1])}: подписанное содержимое изменено после подписания`],
  [new RegExp(`^${TAG} uses GOST \\(the Kazakh/Russian standard\\), which this tool can't check: use NCALayer or ezSigner$`), (m) => `${tag(m[1])} выполнена по ГОСТ (казахстанский/российский стандарт), здесь её не проверить: используйте NCALayer или ezSigner`],
  [new RegExp(`^${TAG} uses an algorithm this tool can't check$`), (m) => `${tag(m[1])}: алгоритм, который здесь не проверить`],
  [new RegExp(`^${TAG}: the certificate was not valid at signing time$`), (m) => `${tag(m[1])}: сертификат был недействителен в момент подписания`],
  [new RegExp(`^${TAG} is broken(?:: (.+))?$`), (m) => `${tag(m[1])} недействительна${m[2] ? `: ${m[2]}` : ""}`],
  [new RegExp(`^${TAG} is valid(?:, signed (\\S+))?$`), (m) => `${tag(m[1])} действительна${m[2] ? `, поставлена ${m[2]}` : ""}`],
  [/^(\d+) bytes were added after this signature: a later signature or form fill, or a change\. Open it in a PDF reader to see the revisions$/, (m) => `После этой подписи добавлено ${m[1]} байт: это может быть ещё одна подпись, заполнение формы или изменение. Откройте файл в PDF-просмотрщике, чтобы увидеть ревизии`],
  [/^Camera metadata: (.+)$/, (m) => `Метаданные камеры: ${m[1].replace(/\btaken (\S+ \S+)$/, "снято $1")}`],
  [/^Cloned area: the patch at (\d+,\d+) appears again at (\d+,\d+) \(on the (.+)px-wide preview\)$/, (m) => `Клонированный участок: фрагмент из точки ${m[1]} повторяется в ${m[2]} (на превью шириной ${m[3]} px)`],
  [/^AI generator traces: (.+)$/, (m) => `Следы ИИ-генератора: ${m[1].replace(/ text chunk$/, " (текстовый блок)").replace(/^IPTC source type /, "тип источника IPTC ")}`],
  [/^Edited in (.+)$/, (m) => `Отредактировано в ${m[1]}`],
  [/^Built from other images: the file lists (\d+) source document\(s\)$/, (m) => `Собрано из других изображений: в файле указано исходных документов: ${m[1]}`],
  [/^Saved again at (.+), after it was taken at (.+)$/, (m) => `Пересохранено ${m[1]}, после съёмки ${m[2]}`],
  [/^Camera recorded (\d+x\d+), the file is (\d+x\d+)$/, (m) => `Камера записала ${m[1]}, а файл ${m[2]}`],
  [/^Camera tags from (.+), but generic libjpeg tables at quality (\d+): the file may have been re-saved by software that kept the tags$/, (m) => `Теги камеры ${m[1]}, но стандартные таблицы libjpeg с качеством ${m[2]}: файл, возможно, пересохранила программа, сохранив теги`],
  [/^Unusual capture date (.+): the clock was wrong or the date was edited$/, (m) => `Странная дата съёмки ${m[1]}: часы были сбиты или дату изменили`],
];

export function tr(s) {
  if (lang !== "ru" || typeof s !== "string") return s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2];
  if (!core) return s;
  if (Object.hasOwn(EXACT, core)) return m[1] + EXACT[core] + m[3];
  for (const [re, fn] of PATTERNS) { const x = re.exec(core); if (x) return m[1] + fn(x) + m[3]; }
  return s;
}

const SKIP = "script, style, code, pre, .hash, .cap, textarea";
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
function fixText(n) {
  if (n.parentElement?.closest(SKIP)) return;
  if (n.__ru !== undefined && n.nodeValue !== n.__ru) { delete n.__ru; delete n.__en; } // the app rewrote it
  if (lang === "ru" && n.__ru === undefined) {
    const t = tr(n.nodeValue);
    if (t !== n.nodeValue) { n.__en = n.nodeValue; n.__ru = t; n.nodeValue = t; }
  } else if (lang === "en" && n.__ru !== undefined) { n.nodeValue = n.__en; delete n.__ru; delete n.__en; }
}
function fixAttrs(el) {
  el.__i18n ||= {};
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a), saved = el.__i18n[a];
    if (saved && cur !== saved.ru) delete el.__i18n[a];
    if (lang === "ru" && !el.__i18n[a]) { const t = tr(cur); if (t !== cur) { el.__i18n[a] = { en: cur, ru: t }; el.setAttribute(a, t); } }
    else if (lang === "en" && el.__i18n[a]) { el.setAttribute(a, el.__i18n[a].en); delete el.__i18n[a]; }
  }
}
export function localize(root = document.body) {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1) return;
  fixAttrs(root);
  for (const el of root.querySelectorAll("[placeholder],[title],[aria-label],[alt]")) fixAttrs(el);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) fixText(n);
}

function apply() {
  document.documentElement.lang = lang;
  const t = document.querySelector("title");
  t.__en ||= t.textContent; t.textContent = lang === "ru" ? EXACT[t.__en] || t.__en : t.__en;
  const b = document.getElementById("lang");
  if (b) { b.textContent = lang === "ru" ? "EN" : "RU"; b.title = lang === "ru" ? "Switch to English" : "Переключить на русский"; }
  localize(document.body);
}
export function setLang(l) {
  lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* private mode */ }
  apply();
}
export const getLang = () => lang;

new MutationObserver((recs) => {
  if (lang !== "ru") return;
  for (const r of recs) {
    if (r.type === "characterData") fixText(r.target);
    else if (r.type === "attributes") fixAttrs(r.target);
    else for (const n of r.addedNodes) localize(n);
  }
}).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });

document.getElementById("lang")?.addEventListener("click", () => setLang(lang === "ru" ? "en" : "ru"));
apply();

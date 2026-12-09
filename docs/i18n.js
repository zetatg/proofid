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

// Mobile UI (below 600px): strings that only the phone layout uses. Added only where the desktop has no entry.
const MOBILE = {
  "Is this file real?": "Это настоящий файл?", "Six checks on any photo or PDF. Nothing is uploaded.": "Шесть проверок любого фото или PDF. Ничего не загружается.",
  "Check a file": "Проверить файл", "Samples": "Примеры", "Paste link": "Вставить ссылку", "Scan QR": "Сканировать QR",
  "Protect your files": "Защитите свои файлы", "Sign a file": "Подписать файл", "Make a .proof for it": "Создайте для него .proof",
  "Search the registry": "Поиск в реестре", "Proofs published on this site": "Пруфы, опубликованные на этом сайте",
  "Sample files": "Файлы-примеры", "Ten test cases to try": "Десять тестовых случаев", "Settings": "Настройки", "History": "История",
  "Pick where the file is": "Где находится файл", "Files": "Файлы", "Photos": "Фото", "Camera": "Камера", "Link": "Ссылка",
  "Have a .proof? Choose it together with its file in Files.": "Есть .proof? Выберите его вместе с файлом в «Файлах».",
  "Close": "Закрыть", "Back": "Назад", "Share": "Поделиться", "Help": "Справка",
  "Test cases that ship with this site.": "Тестовые файлы, которые идут вместе с сайтом.", "Cancel": "Отмена",
  "Not uploaded": "Не загружается", "Integrity": "Целостность", "Done": "Готово", "Signature": "Подпись", "Provenance": "Происхождение",
  "Metadata": "Метаданные", "Pixels": "Пиксели", "Checking…": "Проверяем…", "Waiting": "Ожидание", "Result": "Результат",
  "Verified": "Подтверждён", "Altered": "Изменён", "AI-made": "Сделан ИИ", "Suspicious": "Подозрительный", "Unsigned": "Без подписи",
  "Checks": "Проверки", "How to read": "Как читать", "Findings": "Находки", "File": "Файл", "SHA-256": "SHA-256",
  "Evidence": "Улики", "Export report": "Экспорт отчёта",
  "Nothing to compare": "Не с чем сравнить", "None found": "Не найдена", "No history": "Нет истории", "Not read for PDFs": "Для PDF не читаются",
  "Not used for PDFs": "Для PDF не применяется", "Not listed": "Нет в реестре", "Listed": "В реестре", "Unknown key": "Неизвестный ключ",
  "Broken entry": "Запись повреждена", "Couldn't load": "Не загрузился", "Matches the .proof": "Совпадает с .proof", "Differs from the .proof": "Не совпадает с .proof",
  "Unchanged": "Не изменён", "Changed after signing": "Изменён после подписи", "Not covered": "Не охвачен", "Can't tell": "Нельзя сказать",
  "Matches the registry": "Совпадает с реестром", "Valid": "Действительна", "Broken": "Повреждена", "Can't check": "Нельзя проверить",
  "Valid .proof": "Верный .proof", "Broken .proof": "Повреждённый .proof", "Made by AI": "Сделан ИИ", "History altered": "История изменена",
  "Complete": "Полная", "Signed, no steps": "Подписан, без шагов", "Partial history": "Частичная история", "AI traces": "Следы ИИ",
  "Problem found": "Найдена проблема", "1 note": "1 замечание", "No camera data": "Нет данных камеры", "Consistent": "Согласованы",
  "Copied patch found": "Найден скопированный участок", "No copies found": "Копий не найдено", "Skipped": "Пропущено", "Not run": "Не запускалась",
  "Passed": "Пройдено", "Unclear": "Неясно", "Failed": "Не пройдено", "None": "Нет",
  "Six bars, six checks": "Шесть полосок, шесть проверок", "Each bar on a result is one check, in the same order as the list.": "Каждая полоска в результате — одна проверка, в том же порядке, что и список.",
  "Status": "Статус", "No problem found": "Проблем не найдено", "Something is missing or unusual": "Чего-то не хватает или что-то необычно",
  "A problem was found": "Найдена проблема", "This check does not apply": "Проверка не применяется", "The six checks": "Шесть проверок",
  "Are the bytes unchanged?": "Байты не изменились?", "Who signed it?": "Кто подписал?", "Where did it come from?": "Откуда он взялся?",
  "What do the hidden fields say?": "Что говорят скрытые поля?", "Was part of the picture copied?": "Не скопирована ли часть картинки?",
  "Is it in the public registry?": "Есть ли он в открытом реестре?", "Verdicts": "Вердикты",
  "Signed, and unchanged since it was signed": "Подписан и не менялся после подписи", "Changed after it was signed": "Изменён после подписи",
  "Marked as made by AI": "Помечен как созданный ИИ", "No valid signature, and signs of editing": "Нет действительной подписи и есть следы правки",
  "Nothing here can vouch for this file": "Ничто здесь не может поручиться за этот файл",
  "A valid signature covers this exact file. Who signed it is in the findings below.": "Действительная подпись охватывает именно этот файл. Кто подписал — в находках ниже.",
  "Image check": "Проверка изображения", "Original": "Оригинал", "Error level": "Уровень ошибок", "Clone map": "Карта клонов", "Thumbnail": "Миниатюра",
  "1 copied patch": "1 скопированный участок", "Bright = saved differently": "Ярко = сохранено иначе", "Stored inside the file": "Хранится внутри файла",
  "Treat this as a clue": "Считайте это подсказкой", "Hidden thumbnail": "Скрытая миниатюра",
  "Bright areas changed more when re-saved. Edges and fine texture are always bright; look for a patch that glows differently from similar surroundings.":
    "Яркие области сильнее изменились при пересохранении. Края и мелкая текстура всегда яркие; ищите участок, который светится иначе, чем похожее окружение.",
  "The dashed boxes mark an area that appears twice in the image.": "Пунктирные рамки отмечают участок, который встречается в изображении дважды.",
  "The preview the camera stored inside the file. If it shows more than the photo, the photo was cropped.": "Превью, которое камера сохранила внутри файла. Если на нём видно больше, чем на фото, фото обрезали.",
  "Picture not available": "Изображение недоступно", "This result was opened from History. Check the file again to see the picture and the error-level view.": "Этот результат открыт из истории. Проверьте файл ещё раз, чтобы увидеть изображение и уровень ошибок.",
  "Pixel checks skipped": "Проверка пикселей пропущена", "A patch was copied": "Участок скопирован", "No copied patches": "Скопированных участков нет",
  "Error levels": "Уровни ошибок", "Shown, not judged: compare by eye": "Показываются, но не оцениваются: сравните на глаз",
  "Thumbnail differs": "Миниатюра отличается", "The photo was cropped after capture": "Фото обрезали после съёмки",
  "Measurements": "Измерения", "Clone match": "Совпадение клона", "Clone search": "Поиск клонов", "Source": "Источник", "Copy": "Копия",
 "JPEG quality": "Качество JPEG", "Scanned at": "Разрешение анализа",
  "Clone search finds a patch copied inside the same picture. It misses smooth areas like sky, and it can't see a patch pasted from another photo.":
    "Поиск клонов находит участок, скопированный внутри того же изображения. Он пропускает гладкие области вроде неба и не видит вставок из другого фото.",
  "More evidence": "Другие улики", "Content Credentials": "Content Credentials", "From metadata": "Из метаданных", "Proofs and registry": "Пруфы и реестр", "Found": "Найдены",
  "Flags": "Отметки", "Nothing unusual": "Ничего необычного", "No edit traces in the metadata": "В метаданных нет следов правки", "Fields": "Поля",
  "No EXIF metadata. Normal for screenshots, messenger downloads and exports.": "Нет метаданных EXIF. Обычное дело для скриншотов, файлов из мессенджеров и экспортов.",
  "Tool": "Программа", "Sources": "Источники", "Source type": "Тип источника", "PNG text": "Текст PNG",
  "History of this file": "История этого файла", "Read from metadata. No Content Credentials found.": "Прочитано из метаданных. Content Credentials не найдены.",
  "Captured": "Снято", "Saved with": "Сохранено в", "Saved without credentials": "Сохранено без учётных данных", "No Content Credentials in this file": "В файле нет Content Credentials",
  "Created": "Создан", "Edited": "Отредактирован", "Opened": "Открыт", "Placed": "Вставлен", "Converted": "Преобразован", "Published": "Опубликован",
  "The pixels no longer match the credentials": "Пиксели больше не совпадают с учётными данными", "Pixels changed": "Пиксели изменены",
  "Statements altered": "Утверждения изменены", "The credentials list no editing steps.": "В учётных данных нет шагов правки.",
  "Credentials": "Учётные данные", "Image": "Изображение", "Changed": "Изменено", "Issued by": "Выдан", "Certificate": "Сертификат",
  "Made with": "Создано в", "Title": "Название", "Ingredients": "Ингредиенты", "Author": "Автор", "Statements": "Утверждения", "Timestamp": "Метка времени",
  "Yes, not checked": "Есть, не проверена",
  "ProofID checks the signature and the hashes. It doesn't check the signer against the official C2PA trust list, so read who signed it.":
    "ProofID проверяет подпись и хеши. Он не сверяет подписанта с официальным списком доверия C2PA, поэтому посмотрите, кто подписал.",
  "Most photos don't carry Content Credentials yet. Some newer cameras and phones, and editors like Adobe Photoshop, add them. Social networks often strip them on upload.":
    "У большинства фото пока нет Content Credentials. Их добавляют некоторые новые камеры и телефоны, а также редакторы вроде Adobe Photoshop. Соцсети часто удаляют их при загрузке.",
  "Signatures": "Подписи", "1 signature": "1 подпись", "No signatures": "Подписей нет", "Content changed": "Содержимое изменено", "Signature broken": "Подпись повреждена",
  "This PDF has no digital signatures. A scanned stamp or a drawn signature on the page is only a picture and proves nothing by itself.":
    "В этом PDF нет цифровых подписей. Отсканированная печать или нарисованная подпись на странице — просто картинка и сама по себе ничего не доказывает.",
  "The signer's name comes from their certificate. Kazakh eGov (NCA) signatures use GOST, which browsers can't check: ProofID tells you when that's the case.":
    "Имя подписанта берётся из его сертификата. Подписи eGov (НУЦ РК) используют ГОСТ, который браузеры проверить не могут: ProofID сообщит об этом.",
  "Not changed since signing": "Не менялся после подписи", "Can't tell if it changed": "Нельзя сказать, менялся ли",
  "Signer": "Подписант", "Trust chain": "Цепочка доверия", "Signed by the next one": "Подписан следующим", "Link can't be checked": "Звено нельзя проверить",
  "Top of the chain": "Вершина цепочки", "Issuer not in the file": "Издателя нет в файле", "Details": "Подробности", "Date": "Дата",
  "Cert at signing": "Сертификат при подписи", "Not valid": "Недействителен", "Format": "Формат", "Covers": "Охватывает", "The whole file": "Весь файл",
  "Added later": "Добавлено позже", "Error": "Ошибка",
  ".proof file": "Файл .proof", "Signature valid": "Подпись верна", "Same file": "Тот же файл", "Different file": "Другой файл", "Registered signer": "Зарегистрированный подписант",
  "Signed at": "Подписано", "Signer's page": "Страница подписанта", "No proofs": "Пруфов нет",
  "No .proof was added with this file, and the public registry has no entry for its fingerprint.": "С этим файлом не добавлен .proof, а в открытом реестре нет записи для его отпечатка.",
  "The registry couldn't be loaded.": "Реестр не загрузился.", "Add a .proof by choosing it together with the file in Files.": "Чтобы добавить .proof, выберите его вместе с файлом в «Файлах».",
  "Report preview": "Предпросмотр отчёта", "Verification report": "Отчёт о проверке", "Checked on device": "Проверено на устройстве",
  "The JSON report holds every field ProofID read. Print opens a one-page report you can save as PDF.": "В отчёте JSON — все поля, которые прочитал ProofID. «Печать» открывает отчёт на одну страницу, его можно сохранить как PDF.",
  "Save JSON": "Сохранить JSON", "Print": "Печать", "Share report": "Поделиться отчётом", "People see the result and findings, never your file.": "Люди видят результат и находки, но не ваш файл.",
  "Copy summary": "Копировать сводку", "Result and six checks as text": "Результат и шесть проверок текстом", "Send to…": "Отправить…", "Messages, mail, other apps": "Сообщения, почта, другие приложения",
  "Report": "Отчёт", "JSON or print to PDF": "JSON или печать в PDF",
  "Nothing checked yet": "Пока ничего не проверено", "Every file you check is saved here, so you can come back to it.": "Каждый проверенный файл сохраняется здесь, чтобы к нему можно было вернуться.",
  "All": "Все", "Other": "Другие", "Today": "Сегодня", "Yesterday": "Вчера", "Search files": "Поиск файлов", "No matches": "Нет совпадений", "Try another name or filter.": "Попробуйте другое имя или фильтр.",
  "Recent": "Недавние", "See all": "Все",
  "Can't sign in this browser": "В этом браузере нельзя подписывать", "This browser can't make Ed25519 signatures. Use a recent Chrome, Edge, Firefox or Safari, or the proofid command line.":
    "Этот браузер не умеет делать подписи Ed25519. Используйте свежий Chrome, Edge, Firefox или Safari либо командную строку proofid.",
  "Make your signing key": "Создайте ключ подписи", "Your name goes on every proof you sign. The key stays in this browser.": "Ваше имя будет на каждом пруфе. Ключ остаётся в этом браузере.",
  "Name on your proofs": "Имя на ваших пруфах", "e.g. Akylbek Turmakov": "например, Акылбек Турмаков", "Create key": "Создать ключ", "Import a .proofkey": "Импортировать .proofkey",
  "Passphrase for this key": "Парольная фраза для этого ключа", "Unlock": "Разблокировать",
  "Prove a file is yours": "Докажите, что файл ваш", "Anyone can check your signature with ProofID.": "Любой может проверить вашу подпись в ProofID.", "Choose file to sign": "Выбрать файл для подписи",
  "Your key": "Ваш ключ", "Recently signed": "Недавно подписаны", "Signed": "Подписан", "Sign file": "Подписать файл", "Change": "Изменить", "Signing as": "Подпись от имени",
  "Note (optional, public)": "Заметка (необязательно, публичная)", "e.g. Original photo, taken in Almaty": "например, оригинальное фото, снято в Алматы",
  "Your proof records the file's SHA-256 fingerprint, your name and the time. A .proof file is downloaded; the file itself never leaves your device.":
    "Пруф записывает отпечаток SHA-256 файла, ваше имя и время. Скачивается файл .proof, а сам файл не покидает устройство.",
  "You can't unsign it. The proof says you vouch for this exact file.": "Отменить подпись нельзя. Пруф говорит, что вы ручаетесь именно за этот файл.", "Sign now": "Подписать",
  "Read file": "Чтение файла", "Sign with your key": "Подпись вашим ключом", "Working…": "Выполняется…", "Save .proof file": "Сохранение .proof",
  "Time": "Время", "Proof file": "Файл пруфа", "Publish it": "Опубликуйте",
  "Share signed file": "Поделиться подписанным файлом", "Send the .proof file with the document so others can check it.": "Отправьте файл .proof вместе с документом, чтобы другие могли его проверить.",
  "Share .proof": "Поделиться .proof", "Download .proof again": "Скачать .proof снова", "Copy proof JSON": "Копировать JSON пруфа", "Paste it anywhere": "Вставьте куда угодно",
  "Verify it now": "Проверить сейчас", "Check the file with its proof": "Проверить файл вместе с пруфом",
  "Signing key": "Ключ подписи", "Active": "Активен", "Back up key": "Резервная копия ключа", "Locked with a passphrase, to your files": "Под парольной фразой, в ваши файлы",
  "Copy public key": "Копировать открытый ключ", "Share it with whoever runs a registry": "Передайте тому, кто ведёт реестр", "Forget key": "Забыть ключ",
  "Without a backup you can't sign as this key again": "Без резервной копии подписать этим ключом больше не получится",
  "Stored in this browser only. Export a locked copy to keep it safe or to use it with the command line.": "Хранится только в этом браузере. Экспортируйте зашифрованную копию, чтобы не потерять ключ или использовать его в командной строке.",
  "The backup is locked with a passphrase. Keep both safe.": "Копия защищена парольной фразой. Храните обе в надёжном месте.", "Passphrase for the backup": "Парольная фраза для копии",
  "at least 8 characters": "не короче 8 символов", "Export locked key": "Экспортировать зашифрованный ключ", "Forget this key?": "Забыть этот ключ?",
  "Key active": "Ключ активен", "No signing key yet": "Ключа подписи пока нет", "Make one to sign files": "Создайте его, чтобы подписывать файлы",
  "Appearance": "Оформление", "Dark or light": "Тёмное или светлое", "Dark": "Тёмное", "Light": "Светлое", "Language": "Язык", "App and exported reports": "Приложение и отчёты",
  "Back up, copy or forget": "Копия, экспорт или удаление", "About and privacy": "О приложении и приватность", "Version, source, your data": "Версия, исходный код, ваши данные",
  "Status colours shift slightly between themes to stay readable. Shapes never change.": "Цвета статусов немного меняются между темами, чтобы оставаться читаемыми. Формы не меняются.",
  "Russian": "Русский", "Reports you export use the same language.": "Экспортируемые отчёты будут на этом же языке.",
  "About": "О приложении", "Version 1.0": "Версия 1.0", "Your privacy": "Ваша приватность", "Checks run on this device": "Проверки идут на этом устройстве",
  "Files are never uploaded": "Файлы никуда не загружаются", "No tracking": "Без слежки", "No ads, no analytics": "Без рекламы и аналитики",
  "Stored on this device": "Хранится на устройстве", "History, your key and settings": "История, ваш ключ и настройки", "Source code": "Исходный код",
  "Clear history": "Очистить историю", "Clear history?": "Очистить историю?", "Removes every saved result from this device. Your files and your key stay.": "Удаляет все сохранённые результаты с устройства. Ваши файлы и ключ остаются.",
  "History cleared": "История очищена",
  "Proofs": "Пруфы", "What a proof is": "Что такое пруф", "A .proof records a file's SHA-256 fingerprint, your name and the time, signed with your key. Anyone can check it with ProofID, and you can publish it in the registry.": "Пруф записывает отпечаток SHA-256 файла, ваше имя и время и подписывается вашим ключом. Любой может проверить его в ProofID, а вы можете опубликовать его в реестре.", "Or drop a photo, a PDF or its .proof anywhere on this page": "Или перетащите фото, PDF или его .proof в любое место страницы", "Drop to check": "Отпустите, чтобы проверить", "Drop to sign": "Отпустите, чтобы подписать", "Light theme": "Светлая тема", "Dark theme": "Тёмная тема", "Trusted signers": "Доверенные подписанты", "Name, signer or SHA-256": "Имя, подписант или SHA-256", "Registry entry": "Запись реестра",
  "Verified by": "Проверено", "Registry not loaded": "Реестр не загрузился",
  "Proofs published by the people who run this page. Every file you check is looked up here automatically.": "Пруфы, опубликованные владельцами этой страницы. Каждый проверяемый файл автоматически ищется здесь.",
  "To check a file against this entry, check the file itself: the registry is looked up by its SHA-256.": "Чтобы сверить файл с этой записью, проверьте сам файл: реестр ищется по его SHA-256.",
  "Check the name for typos, or search by the signer's name or the file's SHA-256.": "Проверьте имя на опечатки или ищите по имени подписанта или SHA-256 файла.", "Clear search": "Очистить поиск",
  "Check a link": "Проверить ссылку", "Link to a photo or PDF": "Ссылка на фото или PDF", "Paste": "Вставить", "Scan instead": "Сканировать QR", "Recent links": "Недавние ссылки",
  "ProofID downloads the file to this device and checks it here. The website has to allow it: many don't, and then nothing is checked.": "ProofID скачивает файл на устройство и проверяет его здесь. Сайт должен это разрешать: многие не разрешают, и тогда проверить нельзя.",
  "Check link": "Проверить ссылку", "Type or paste a link first": "Сначала введите или вставьте ссылку", "Couldn't read the clipboard": "Не удалось прочитать буфер обмена",
  "Can't reach the file": "Файл недоступен", "The link may be wrong, the website is down, or it doesn't let other sites download its files. Nothing was checked.": "Ссылка может быть неверной, сайт может не работать или не разрешать скачивать свои файлы с других сайтов. Ничего не проверено.",
  "Try again": "Повторить", "Edit link": "Изменить ссылку", "You're offline": "Нет подключения",
  "Integrity, signature, metadata and pixel checks still work. The registry check runs when you reconnect.": "Проверки целостности, подписи, метаданных и пикселей работают. Реестр проверится, когда появится сеть.",
  "Integrity, signature, metadata and pixel checks still work on files you have. A link needs a connection.": "Проверки целостности, подписи, метаданных и пикселей работают с файлами на устройстве. Для ссылки нужна сеть.",
  "Check a file anyway": "Всё равно проверить файл", "Can't check this file": "Этот файл не проверить", "Choose another file": "Выбрать другой файл", "What files work?": "Какие файлы подходят?",
  "Camera access is off": "Доступ к камере выключен", "Allow the camera for this site in your browser settings to scan QR codes.": "Разрешите камеру для этого сайта в настройках браузера, чтобы сканировать QR-коды.",
  "Enter a link instead": "Ввести ссылку", "Scan a QR code": "Сканируйте QR-код", "With a link to a file": "Со ссылкой на файл", "Enter link": "Ввести ссылку", "From photos": "Из фото",
  "No QR code found in that picture": "На этой картинке нет QR-кода", "SHA-256 copied": "SHA-256 скопирован", "Summary copied": "Сводка скопирована",
  "Public key copied": "Открытый ключ скопирован", "Couldn't copy": "Не удалось скопировать",
  "A verdict is evidence, not a ruling. Read the reasons.": "Вердикт — это улика, а не приговор. Читайте причины.",
  "That .proof file isn't valid JSON": "Этот файл .proof — не корректный JSON",
};
for (const [k, v] of Object.entries(MOBILE)) if (!Object.hasOwn(EXACT, k.trim())) EXACT[k.trim()] = v;
const nPlural = (n, a, b, c) => `${n} ${plural(+n, a, b, c)}`;
PATTERNS.push(
  [/^Checking (.+)$/, (m) => `Проверяем ${m[1]}`],
  [/^(\d) of 6 checks done$/, (m) => `Готово ${m[1]} из 6 проверок`],
  [/^(\d) of 6 (failed|passed)( · (.+))?$/, (m) => `${m[1]} из 6 ${m[2] === "failed" ? "не пройдено" : "пройдено"}${m[3] ? ` · ${m[4]}` : ""}`],
  [/^All (\d+)$/, (m) => `Все ${m[1]}`], [/^Flagged (\d+)$/, (m) => `Отмечено ${m[1]}`],
  [/^about (\d+)$/, (m) => `около ${m[1]}`],
  [/^avg ([\d.]+) · (\d+) high$/, (m) => `в среднем ${m[1]} · высоких: ${m[2]}`],
  [/^(\d+) blocks$/, (m) => `блоков: ${m[1]}`],
  [/^A (\d+)×(\d+) px area appears twice$/, (m) => `Участок ${m[1]}×${m[2]} пикс. встречается дважды`],
  [/^([\d,]+) textured blocks compared$/, (m) => `Сравнено фактурных блоков: ${m[1]}`],
  [/^(\d+) fields, (\d+) flagged$/, (m) => `Полей: ${m[1]}, отмечено: ${m[2]}`],
  [/^(\d+) notes$/, (m) => nPlural(m[1], "замечание", "замечания", "замечаний")],
  [/^(\d+) valid$/, (m) => `${m[1]} действительны`],
  [/^(\d+) signatures$/, (m) => nPlural(m[1], "подпись", "подписи", "подписей")],
  [/^(\d+) files?$/, (m) => nPlural(m[1], "файл", "файла", "файлов")],
  [/^(\d+) document\(s\)$/, (m) => `документов: ${m[1]}`],
  [/^In (.+)$/, (m) => `В файле ${m[1]}`],
  [/^From Content Credentials signed by (.+)\.$/, (m) => `Из Content Credentials, подписанных ${m[1]}.`],
  [/^(\d+) intact(, (\d+) altered)?$/, (m) => `целых: ${m[1]}${m[2] ? `, изменённых: ${m[3]}` : ""}`],
  [/^(\d+) statement\(s\) were changed$/, (m) => `Изменено утверждений: ${m[1]}`],
  [/^Up to byte (\d+)$/, (m) => `До байта ${m[1]}`],
  [/^Signing (.+)$/, (m) => `Подписываем ${m[1]}`],
  [/^Step (\d) of 3$/, (m) => `Шаг ${m[1]} из 3`],
  [/^Just now · (.+)$/, (m) => `Только что · ${m[1]}`],
  [/^Sign (.+)\?$/, (m) => `Подписать ${m[1]}?`],
  [/^Today, (.+)$/, (m) => `Сегодня, ${m[1]}`], [/^Yesterday, (.+)$/, (m) => `Вчера, ${m[1]}`],
  [/^Checked (.+)\. Open the file again to see its pictures\.$/, (m) => `Проверено ${m[1]}. Откройте файл ещё раз, чтобы увидеть изображения.`],
  [/^Put the \.proof in your clone of this repository and run proofid registry add (.+), then commit and push\. Anyone who checks this exact file will see your name\.$/,
    (m) => `Положите .proof в свой клон этого репозитория и выполните proofid registry add ${m[1]}, затем сделайте commit и push. Любой, кто проверит именно этот файл, увидит ваше имя.`],
  [/^ProofID checks JPEG, PNG, WebP, HEIC and PDF files\. This one is (?:a \.(\S+) file|something else)\.$/, (m) => `ProofID проверяет файлы JPEG, PNG, WebP, HEIC и PDF. ${m[1] ? `Этот файл — .${m[1]}.` : "Этот файл другого типа."}`],
  [/^([\d.]+) (B|KB|MB)$/, (m) => `${m[1]} ${{ B: "Б", KB: "КБ", MB: "МБ" }[m[2]]}`],
  [/^Not a link: (.+)$/, (m) => `Это не ссылка: ${m[1]}`],
  [/^The thumbnail stored inside the file( \((\d+) × (\d+)\))?\. Editors often forget to update it\.$/, (m) => `Миниатюра, сохранённая внутри файла${m[1] ? ` (${m[2]} × ${m[3]})` : ""}. Редакторы часто забывают её обновить.`],
);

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

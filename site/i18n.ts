/**
 * Interface text. Each entry lists the languages in the order of LANGUAGES.
 * Names, research topics and openings stay in their original language.
 */
export const LANGUAGES = [
  ["en", "English"],
  ["hi", "हिन्दी"],
  ["es", "Español"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["pt", "Português"],
  ["zh", "中文"],
  ["ja", "日本語"],
  ["ar", "العربية"],
] as const;

export type Lang = (typeof LANGUAGES)[number][0];

export const MESSAGES = {
  title: ["Find professors and open research positions worldwide", "दुनिया भर में प्रोफ़ेसर और शोध पद खोजें", "Encuentra profesores y plazas de investigación en todo el mundo", "Trouvez des professeurs et des postes de recherche dans le monde entier", "Professuren und offene Forschungsstellen weltweit finden", "Encontre professores e vagas de pesquisa no mundo todo", "查找全球教授与科研职位", "世界中の教授と研究職を探す", "ابحث عن الأساتذة والوظائف البحثية حول العالم"],
  subtitle: ["PhD, postdoc, Master and research openings, with direct links to lab pages.", "पीएचडी, पोस्टडॉक, मास्टर और शोध पद, लैब पेज के सीधे लिंक के साथ।", "Plazas de doctorado, posdoctorado, máster e investigación, con enlaces directos a los laboratorios.", "Offres de thèse, postdoc, master et recherche, avec des liens directs vers les laboratoires.", "Promotions-, Postdoc-, Master- und Forschungsstellen mit direkten Links zu den Arbeitsgruppen.", "Vagas de doutorado, pós-doutorado, mestrado e pesquisa, com links diretos para os laboratórios.", "博士、博士后、硕士及科研职位，直达实验室主页。", "博士・ポスドク・修士・研究職の募集を、研究室ページへの直接リンク付きで掲載。", "فرص الدكتوراه وما بعد الدكتوراه والماجستير والبحث، مع روابط مباشرة لصفحات المختبرات."],
  tab_scientists: ["Scientists", "वैज्ञानिक", "Científicos", "Scientifiques", "Forschende", "Cientistas", "科学家", "研究者", "العلماء"],
  tab_vacancies: ["Openings", "रिक्तियाँ", "Vacantes", "Offres", "Stellen", "Vagas", "职位", "募集", "الوظائف"],
  tab_countries: ["Countries", "देश", "Países", "Pays", "Länder", "Países", "国家/地区", "国・地域", "الدول"],
  tab_updates: ["Updates", "अपडेट", "Novedades", "Actualités", "Neuigkeiten", "Novidades", "动态", "更新情報", "المستجدات"],
  tab_saved: ["My list", "मेरी सूची", "Mi lista", "Ma liste", "Meine Liste", "Minha lista", "我的列表", "マイリスト", "قائمتي"],
  stat_openings: ["Open positions", "खुले पद", "Plazas abiertas", "Postes ouverts", "Offene Stellen", "Vagas abertas", "开放职位", "募集中", "وظائف مفتوحة"],
  search: ["Search", "खोजें", "Buscar", "Rechercher", "Suche", "Buscar", "搜索", "検索", "بحث"],
  search_ph: ["Name, university, topic…", "नाम, विश्वविद्यालय, विषय…", "Nombre, universidad, tema…", "Nom, université, sujet…", "Name, Universität, Thema…", "Nome, universidade, tema…", "姓名、大学、主题…", "氏名、大学、テーマ…", "الاسم، الجامعة، الموضوع…"],
  filters: ["Filters", "फ़िल्टर", "Filtros", "Filtres", "Filter", "Filtros", "筛选", "絞り込み", "عوامل التصفية"],
  reset: ["Clear all", "सब हटाएँ", "Borrar todo", "Tout effacer", "Alle löschen", "Limpar tudo", "全部清除", "すべて解除", "مسح الكل"],
  field: ["Field", "क्षेत्र", "Área", "Domaine", "Fachgebiet", "Área", "学科", "分野", "المجال"],
  subfield: ["Subfield", "उपक्षेत्र", "Subárea", "Spécialité", "Teilgebiet", "Subárea", "研究方向", "専門", "التخصص الدقيق"],
  level: ["Level", "स्तर", "Nivel", "Niveau", "Stufe", "Nível", "级别", "レベル", "المستوى"],
  region: ["Region", "महाद्वीप क्षेत्र", "Región", "Région", "Region", "Região", "地区", "地域", "المنطقة"],
  country: ["Country", "देश", "País", "Pays", "Land", "País", "国家/地区", "国・地域", "الدولة"],
  institute: ["University or institute", "विश्वविद्यालय या संस्थान", "Universidad o instituto", "Université ou institut", "Universität oder Institut", "Universidade ou instituto", "大学或研究所", "大学・研究所", "الجامعة أو المعهد"],
  all: ["All", "सभी", "Todos", "Tous", "Alle", "Todos", "全部", "すべて", "الكل"],
  only_hiring: ["Only with open positions", "केवल खुले पद वाले", "Solo con plazas abiertas", "Seulement avec des postes ouverts", "Nur mit offenen Stellen", "Só com vagas abertas", "仅显示有职位的", "募集中のみ", "ذات الوظائف المفتوحة فقط"],
  only_funded: ["Only if funding is mentioned", "केवल जहाँ फ़ंडिंग का उल्लेख है", "Solo si se menciona financiación", "Seulement si un financement est mentionné", "Nur mit erwähnter Finanzierung", "Só se houver menção a financiamento", "仅显示提及资助的", "資金援助の記載があるもののみ", "فقط عند ذكر التمويل"],
  only_email: ["Only with a personal email", "केवल निजी ईमेल वाले", "Solo con correo personal", "Seulement avec un e-mail personnel", "Nur mit persönlicher E-Mail", "Só com e-mail pessoal", "仅显示有个人邮箱的", "個人メールがある人のみ", "فقط من لديه بريد شخصي"],
  interests: ["Your research interests", "आपकी शोध रुचियाँ", "Tus intereses de investigación", "Vos intérêts de recherche", "Ihre Forschungsinteressen", "Seus interesses de pesquisa", "您的研究兴趣", "あなたの研究関心", "اهتماماتك البحثية"],
  interests_ph: ["e.g. ultrafast lasers, graphene", "जैसे ultrafast lasers, graphene", "p. ej. ultrafast lasers, graphene", "p. ex. ultrafast lasers, graphene", "z. B. ultrafast lasers, graphene", "ex.: ultrafast lasers, graphene", "例如 ultrafast lasers, graphene", "例: ultrafast lasers, graphene", "مثل ultrafast lasers, graphene"],
  interests_help: ["Write in English to rank results by fit. This stays on your device.", "परिणामों को मिलान के क्रम में देखने के लिए अंग्रेज़ी में लिखें। यह आपके डिवाइस पर ही रहता है।", "Escribe en inglés para ordenar por afinidad. No sale de tu dispositivo.", "Écrivez en anglais pour trier par pertinence. Cela reste sur votre appareil.", "Auf Englisch eingeben, um nach Übereinstimmung zu sortieren. Bleibt auf Ihrem Gerät.", "Escreva em inglês para ordenar por afinidade. Fica no seu dispositivo.", "请用英文填写，结果将按匹配度排序。内容仅保存在您的设备上。", "英語で入力すると適合度順に並びます。入力内容は端末内にのみ保存されます。", "اكتب بالإنجليزية لترتيب النتائج حسب الملاءمة. يبقى ذلك على جهازك."],
  match: ["match", "मिलान", "afinidad", "pertinence", "Übereinstimmung", "afinidade", "匹配", "適合", "تطابق"],
  sort: ["Sort by", "क्रम", "Ordenar por", "Trier par", "Sortieren nach", "Ordenar por", "排序", "並べ替え", "الترتيب حسب"],
  sort_match: ["Best match", "सर्वोत्तम मिलान", "Mayor afinidad", "Pertinence", "Beste Übereinstimmung", "Maior afinidade", "最佳匹配", "適合度", "الأفضل تطابقًا"],
  sort_openings: ["Most openings", "सबसे अधिक रिक्तियाँ", "Más vacantes", "Plus d'offres", "Meiste Stellen", "Mais vagas", "职位最多", "募集の多い順", "الأكثر وظائف"],
  sort_name: ["Name", "नाम", "Nombre", "Nom", "Name", "Nome", "姓名", "氏名", "الاسم"],
  sort_recent: ["Newest", "नवीनतम", "Más recientes", "Plus récentes", "Neueste", "Mais recentes", "最新", "新着順", "الأحدث"],
  sort_deadline: ["Deadline", "अंतिम तिथि", "Fecha límite", "Date limite", "Bewerbungsfrist", "Prazo", "截止日期", "締切", "الموعد النهائي"],
  results: ["Results", "परिणाम", "Resultados", "Résultats", "Ergebnisse", "Resultados", "结果", "件数", "النتائج"],
  load_more: ["Show more", "और दिखाएँ", "Mostrar más", "Afficher plus", "Mehr anzeigen", "Mostrar mais", "显示更多", "もっと見る", "عرض المزيد"],
  no_results: ["Nothing matches these filters.", "इन फ़िल्टर से कुछ नहीं मिला।", "Nada coincide con estos filtros.", "Aucun résultat pour ces filtres.", "Keine Treffer für diese Filter.", "Nada corresponde a estes filtros.", "没有符合条件的结果。", "条件に合う結果がありません。", "لا توجد نتائج مطابقة."],
  save: ["Save", "सहेजें", "Guardar", "Enregistrer", "Merken", "Salvar", "收藏", "保存", "حفظ"],
  saved: ["Saved", "सहेजा गया", "Guardado", "Enregistré", "Gemerkt", "Salvo", "已收藏", "保存済み", "محفوظ"],
  profile: ["Profile", "प्रोफ़ाइल", "Perfil", "Profil", "Profil", "Perfil", "详情", "プロフィール", "الملف"],
  lab_page: ["Lab page", "लैब पेज", "Página del laboratorio", "Page du laboratoire", "Laborseite", "Página do laboratório", "实验室主页", "研究室ページ", "صفحة المختبر"],
  apply: ["View and apply", "देखें और आवेदन करें", "Ver y solicitar", "Voir et postuler", "Ansehen und bewerben", "Ver e candidatar-se", "查看并申请", "詳細・応募", "عرض والتقديم"],
  email: ["Email", "ईमेल", "Correo", "E-mail", "E-Mail", "E-mail", "邮箱", "メール", "البريد"],
  office_email: ["Office email", "कार्यालय ईमेल", "Correo de la oficina", "E-mail du secrétariat", "E-Mail des Sekretariats", "E-mail da secretaria", "办公室邮箱", "事務室メール", "بريد المكتب"],
  office_note: ["This address reaches an office or assistant, not the professor directly.", "यह पता कार्यालय या सहायक का है, सीधे प्रोफ़ेसर का नहीं।", "Esta dirección es de una oficina o asistente, no del profesor.", "Cette adresse est celle d'un secrétariat, pas du professeur.", "Diese Adresse gehört einem Sekretariat, nicht der Professorin oder dem Professor.", "Este endereço é de uma secretaria ou assistente, não do professor.", "此邮箱属于办公室或助理，并非教授本人。", "このアドレスは事務室または秘書宛てで、教授本人ではありません。", "هذا العنوان يخص مكتبًا أو مساعدًا وليس الأستاذ مباشرة."],
  supervisor: ["Contact", "संपर्क", "Contacto", "Contact", "Kontakt", "Contato", "联系人", "担当", "جهة الاتصال"],
  last_day: ["Closes today", "आज अंतिम दिन", "Cierra hoy", "Dernier jour", "Endet heute", "Encerra hoje", "今日截止", "本日締切", "يغلق اليوم"],
  funded: ["Funding mentioned", "फ़ंडिंग का उल्लेख", "Menciona financiación", "Financement mentionné", "Finanzierung erwähnt", "Menciona financiamento", "提及资助", "資金援助の記載あり", "التمويل مذكور"],
  new: ["New", "नया", "Nuevo", "Nouveau", "Neu", "Novo", "新", "新着", "جديد"],
  found_on: ["Found", "मिला", "Encontrada", "Trouvée", "Gefunden", "Encontrada", "发现于", "検出日", "عُثر عليها"],
  auto_note: ["Found automatically on the lab page. Check there before applying.", "लैब पेज पर स्वतः मिला। आवेदन से पहले वहाँ जाँच लें।", "Detectada automáticamente en la página. Compruébala antes de solicitar.", "Détectée automatiquement sur la page. Vérifiez avant de postuler.", "Automatisch auf der Laborseite gefunden. Vor der Bewerbung dort prüfen.", "Detectada automaticamente na página. Confira antes de se candidatar.", "由系统在实验室主页自动发现，申请前请核实。", "研究室ページから自動検出しました。応募前にご確認ください。", "عُثر عليها آليًا في صفحة المختبر. تحقق منها قبل التقديم."],
  add_calendar: ["Add to calendar", "कैलेंडर में जोड़ें", "Añadir al calendario", "Ajouter au calendrier", "In den Kalender", "Adicionar à agenda", "添加到日历", "カレンダーに追加", "أضف إلى التقويم"],
  close: ["Close", "बंद करें", "Cerrar", "Fermer", "Schließen", "Fechar", "关闭", "閉じる", "إغلاق"],
  no_openings: ["No open positions found at the moment.", "अभी कोई खुला पद नहीं मिला।", "No hay plazas abiertas por ahora.", "Aucun poste ouvert pour le moment.", "Derzeit keine offenen Stellen gefunden.", "Nenhuma vaga aberta no momento.", "目前未发现开放职位。", "現在募集は見つかっていません。", "لا توجد وظائف مفتوحة حاليًا."],
  draft: ["Email draft", "ईमेल का मसौदा", "Borrador de correo", "Brouillon d'e-mail", "E-Mail-Entwurf", "Rascunho de e-mail", "邮件草稿", "メール下書き", "مسودة البريد"],
  your_name: ["Your name", "आपका नाम", "Tu nombre", "Votre nom", "Ihr Name", "Seu nome", "您的姓名", "お名前", "اسمك"],
  your_background: ["Your background in one or two sentences", "एक-दो वाक्यों में आपकी पृष्ठभूमि", "Tu perfil en una o dos frases", "Votre parcours en une ou deux phrases", "Ihr Hintergrund in ein bis zwei Sätzen", "Seu perfil em uma ou duas frases", "用一两句话介绍您的背景", "経歴を1〜2文で", "خلفيتك في جملة أو جملتين"],
  subject: ["Subject", "विषय", "Asunto", "Objet", "Betreff", "Assunto", "主题", "件名", "الموضوع"],
  message: ["Message", "संदेश", "Mensaje", "Message", "Nachricht", "Mensagem", "正文", "本文", "الرسالة"],
  copy: ["Copy", "कॉपी करें", "Copiar", "Copier", "Kopieren", "Copiar", "复制", "コピー", "نسخ"],
  copied: ["Copied", "कॉपी हो गया", "Copiado", "Copié", "Kopiert", "Copiado", "已复制", "コピーしました", "تم النسخ"],
  open_mail: ["Open in mail app", "मेल ऐप में खोलें", "Abrir en el correo", "Ouvrir dans la messagerie", "Im Mailprogramm öffnen", "Abrir no e-mail", "在邮件应用中打开", "メールアプリで開く", "فتح في تطبيق البريد"],
  outreach: ["Your progress", "आपकी प्रगति", "Tu progreso", "Votre suivi", "Ihr Stand", "Seu progresso", "联系进度", "連絡状況", "تقدمك"],
  st_None: ["Not started", "शुरू नहीं", "Sin empezar", "Pas commencé", "Nicht begonnen", "Não iniciado", "未开始", "未着手", "لم يبدأ"],
  st_Saved: ["Saved", "सहेजा गया", "Guardado", "Enregistré", "Gemerkt", "Salvo", "已收藏", "保存済み", "محفوظ"],
  st_Drafted: ["Drafted", "मसौदा तैयार", "Redactado", "Rédigé", "Entworfen", "Rascunhado", "已起草", "下書き済み", "تمت الصياغة"],
  st_Emailed: ["Emailed", "ईमेल भेजा", "Enviado", "Envoyé", "Gesendet", "Enviado", "已发送", "送信済み", "أُرسل"],
  st_Replied: ["Replied", "उत्तर मिला", "Respondió", "Réponse reçue", "Antwort erhalten", "Respondeu", "已回复", "返信あり", "تم الرد"],
  st_Interview: ["Interview", "साक्षात्कार", "Entrevista", "Entretien", "Gespräch", "Entrevista", "面试", "面接", "مقابلة"],
  follow_up: ["Emailed {n} days ago. Time for a polite follow-up?", "{n} दिन पहले ईमेल भेजा। विनम्र अनुस्मारक भेजें?", "Enviado hace {n} días. ¿Un recordatorio amable?", "Envoyé il y a {n} jours. Une relance polie ?", "Vor {n} Tagen gesendet. Zeit für eine freundliche Nachfrage?", "Enviado há {n} dias. Hora de um lembrete educado?", "已发送 {n} 天，是否礼貌跟进？", "送信から{n}日。丁寧に再連絡しますか？", "أُرسل قبل {n} يومًا. هل حان وقت متابعة لطيفة؟"],
  page_log: ["Changes on this page", "इस पेज पर बदलाव", "Cambios en esta página", "Changements sur cette page", "Änderungen auf dieser Seite", "Mudanças nesta página", "该页面的更新", "このページの変更", "تغييرات هذه الصفحة"],
  no_updates: ["No changes recorded yet. Each page is compared with its previous visit.", "अभी कोई बदलाव दर्ज नहीं। हर पेज की तुलना पिछली बार से की जाती है।", "Aún no hay cambios. Cada página se compara con la visita anterior.", "Aucun changement pour l'instant. Chaque page est comparée à la visite précédente.", "Noch keine Änderungen. Jede Seite wird mit dem letzten Besuch verglichen.", "Nenhuma mudança ainda. Cada página é comparada com a visita anterior.", "暂无更新。系统会将每个页面与上次访问时进行比较。", "まだ変更はありません。各ページを前回の訪問時と比較しています。", "لا تغييرات بعد. تُقارن كل صفحة بالزيارة السابقة."],
  up_vacancy_detected: ["New opening", "नई रिक्ति", "Nueva vacante", "Nouvelle offre", "Neue Stelle", "Nova vaga", "新职位", "新着募集", "وظيفة جديدة"],
  up_vacancy_closed: ["Closed", "बंद", "Cerrada", "Clôturée", "Geschlossen", "Encerrada", "已关闭", "募集終了", "أُغلقت"],
  up_news_update: ["Page changed", "पेज बदला", "Página modificada", "Page modifiée", "Seite geändert", "Página alterada", "页面更新", "ページ更新", "تغيّرت الصفحة"],
  up_profile_verified: ["Profile updated", "प्रोफ़ाइल अपडेट", "Perfil actualizado", "Profil mis à jour", "Profil aktualisiert", "Perfil atualizado", "资料已更新", "プロフィール更新", "حُدّث الملف"],
  save_search: ["Save this search", "यह खोज सहेजें", "Guardar esta búsqueda", "Enregistrer cette recherche", "Suche speichern", "Salvar esta busca", "保存此搜索", "この検索を保存", "احفظ هذا البحث"],
  saved_searches: ["Saved searches", "सहेजी गई खोजें", "Búsquedas guardadas", "Recherches enregistrées", "Gespeicherte Suchen", "Buscas salvas", "已保存的搜索", "保存した検索", "عمليات البحث المحفوظة"],
  saved_people: ["Saved scientists", "सहेजे गए वैज्ञानिक", "Científicos guardados", "Scientifiques enregistrés", "Gemerkte Forschende", "Cientistas salvos", "已收藏的科学家", "保存した研究者", "العلماء المحفوظون"],
  saved_openings: ["Saved openings", "सहेजी गई रिक्तियाँ", "Vacantes guardadas", "Offres enregistrées", "Gemerkte Stellen", "Vagas salvas", "已收藏的职位", "保存した募集", "الوظائف المحفوظة"],
  saved_empty: ["Nothing saved yet. Use the Save buttons while browsing. Your list stays in this browser.", "अभी कुछ नहीं सहेजा। ब्राउज़ करते समय सहेजें बटन का उपयोग करें। सूची इसी ब्राउज़र में रहती है।", "Aún no hay nada. Usa los botones Guardar. Tu lista se queda en este navegador.", "Rien pour l'instant. Utilisez les boutons Enregistrer. Votre liste reste dans ce navigateur.", "Noch nichts gemerkt. Nutzen Sie die Merken-Schaltflächen. Die Liste bleibt in diesem Browser.", "Nada salvo ainda. Use os botões Salvar. Sua lista fica neste navegador.", "尚未收藏任何内容。浏览时点击收藏即可，列表仅保存在此浏览器中。", "まだ保存がありません。保存ボタンをお使いください。リストはこのブラウザ内に残ります。", "لا شيء محفوظ بعد. استخدم أزرار الحفظ. تبقى قائمتك في هذا المتصفح."],
  closed_since: ["A saved opening has closed.", "सहेजी गई एक रिक्ति बंद हो गई है।", "Una vacante guardada se ha cerrado.", "Une offre enregistrée est close.", "Eine gemerkte Stelle wurde geschlossen.", "Uma vaga salva foi encerrada.", "一个已收藏的职位已关闭。", "保存した募集が終了しました。", "أُغلقت وظيفة محفوظة."],
  remove: ["Remove", "हटाएँ", "Quitar", "Supprimer", "Entfernen", "Remover", "移除", "削除", "إزالة"],
  export_csv: ["Download CSV", "CSV डाउनलोड करें", "Descargar CSV", "Télécharger en CSV", "CSV herunterladen", "Baixar CSV", "下载 CSV", "CSVをダウンロード", "تنزيل CSV"],
  rss: ["RSS feed", "RSS फ़ीड", "Canal RSS", "Flux RSS", "RSS-Feed", "Feed RSS", "RSS 订阅", "RSSフィード", "خلاصة RSS"],
  rss_help: ["Get new openings in any feed reader:", "किसी भी फ़ीड रीडर में नई रिक्तियाँ पाएँ:", "Recibe nuevas vacantes en cualquier lector:", "Recevez les nouvelles offres dans votre lecteur :", "Neue Stellen im Feedreader erhalten:", "Receba novas vagas em qualquer leitor:", "在任意阅读器中订阅新职位：", "フィードリーダーで新着募集を受け取る:", "احصل على الوظائف الجديدة في أي قارئ:"],
  updated: ["Data updated", "डेटा अपडेट", "Datos actualizados", "Données mises à jour", "Datenstand", "Dados atualizados", "数据更新于", "データ更新", "آخر تحديث للبيانات"],
  theme: ["Light or dark", "हल्का या गहरा", "Claro u oscuro", "Clair ou sombre", "Hell oder dunkel", "Claro ou escuro", "浅色或深色", "明暗の切り替え", "فاتح أو داكن"],
  language: ["Language", "भाषा", "Idioma", "Langue", "Sprache", "Idioma", "语言", "言語", "اللغة"],
  load_error: ["The data could not be loaded. Check your connection and try again.", "डेटा लोड नहीं हुआ। कनेक्शन जाँचें और फिर कोशिश करें।", "No se pudieron cargar los datos. Revisa la conexión e inténtalo de nuevo.", "Impossible de charger les données. Vérifiez la connexion et réessayez.", "Die Daten konnten nicht geladen werden. Verbindung prüfen und erneut versuchen.", "Não foi possível carregar os dados. Verifique a conexão e tente de novo.", "无法加载数据，请检查网络后重试。", "データを読み込めませんでした。接続を確認して再度お試しください。", "تعذر تحميل البيانات. تحقق من الاتصال وحاول مجددًا."],
  retry: ["Try again", "फिर कोशिश करें", "Reintentar", "Réessayer", "Erneut versuchen", "Tentar de novo", "重试", "再試行", "أعد المحاولة"],
  skip: ["Skip to results", "परिणामों पर जाएँ", "Ir a los resultados", "Aller aux résultats", "Zu den Ergebnissen", "Ir para os resultados", "跳到结果", "結果へ移動", "انتقل إلى النتائج"],
  "PhD": ["PhD", "पीएचडी", "Doctorado", "Doctorat", "Promotion", "Doutorado", "博士", "博士課程", "دكتوراه"],
  "PostDoc": ["Postdoc", "पोस्टडॉक", "Posdoctorado", "Postdoc", "Postdoc", "Pós-doutorado", "博士后", "ポスドク", "ما بعد الدكتوراه"],
  "Master": ["Master", "मास्टर", "Máster", "Master", "Master", "Mestrado", "硕士", "修士", "ماجستير"],
  "Research Assistant": ["Research assistant", "शोध सहायक", "Asistente de investigación", "Assistant de recherche", "Forschungsassistenz", "Assistente de pesquisa", "研究助理", "研究補助", "مساعد باحث"],
  "Faculty": ["Faculty", "फ़ैकल्टी", "Profesorado", "Enseignant-chercheur", "Professur", "Docente", "教职", "教員", "هيئة تدريس"],
  "Physics": ["Physics", "भौतिकी", "Física", "Physique", "Physik", "Física", "物理学", "物理学", "الفيزياء"],
  "Computer Science": ["Computer Science", "कंप्यूटर विज्ञान", "Informática", "Informatique", "Informatik", "Ciência da computação", "计算机科学", "計算機科学", "علوم الحاسوب"],
  "Biology & Life Sciences": ["Biology & Life Sciences", "जीव विज्ञान", "Biología y ciencias de la vida", "Biologie et sciences de la vie", "Biologie und Lebenswissenschaften", "Biologia e ciências da vida", "生物与生命科学", "生物学・生命科学", "الأحياء وعلوم الحياة"],
  "Chemistry": ["Chemistry", "रसायन विज्ञान", "Química", "Chimie", "Chemie", "Química", "化学", "化学", "الكيمياء"],
  "Mathematics": ["Mathematics", "गणित", "Matemáticas", "Mathématiques", "Mathematik", "Matemática", "数学", "数学", "الرياضيات"],
  "Earth & Climate Science": ["Earth & Climate Science", "पृथ्वी और जलवायु विज्ञान", "Ciencias de la Tierra y del clima", "Sciences de la Terre et du climat", "Erd- und Klimawissenschaften", "Ciências da Terra e do clima", "地球与气候科学", "地球・気候科学", "علوم الأرض والمناخ"],
  "North America": ["North America", "उत्तर अमेरिका", "América del Norte", "Amérique du Nord", "Nordamerika", "América do Norte", "北美洲", "北米", "أمريكا الشمالية"],
  "South America": ["South America", "दक्षिण अमेरिका", "América del Sur", "Amérique du Sud", "Südamerika", "América do Sul", "南美洲", "南米", "أمريكا الجنوبية"],
  "Europe": ["Europe", "यूरोप", "Europa", "Europe", "Europa", "Europa", "欧洲", "ヨーロッパ", "أوروبا"],
  "Asia": ["Asia", "एशिया", "Asia", "Asie", "Asien", "Ásia", "亚洲", "アジア", "آسيا"],
  "Middle East": ["Middle East", "मध्य पूर्व", "Oriente Medio", "Moyen-Orient", "Naher Osten", "Oriente Médio", "中东", "中東", "الشرق الأوسط"],
  "Africa": ["Africa", "अफ़्रीका", "África", "Afrique", "Afrika", "África", "非洲", "アフリカ", "أفريقيا"],
  "Oceania": ["Oceania", "ओशिआनिया", "Oceanía", "Océanie", "Ozeanien", "Oceania", "大洋洲", "オセアニア", "أوقيانوسيا"],
} as const satisfies Record<
  string,
  readonly [string, string, string, string, string, string, string, string, string]
>;

export type MessageKey = keyof typeof MESSAGES;

export function translate(lang: Lang, key: string, n?: number | string): string {
  const entry = (MESSAGES as Record<string, readonly string[]>)[key];
  const text = entry?.[LANGUAGES.findIndex(([code]) => code === lang)] ?? entry?.[0] ?? key;
  return n === undefined ? text : text.replace("{n}", String(n));
}

/** The first supported language the browser asks for. */
export function pickLanguage(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const match = LANGUAGES.find(([code]) => code === tag.toLowerCase().split("-")[0]);
    if (match) return match[0];
  }
  return "en";
}

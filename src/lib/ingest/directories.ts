/**
 * Department directories that are read with one shared reader. Each entry says
 * where a person's card starts and how to find the name, post and topics in it.
 * The patterns were written against the real pages; a page that changes its
 * layout gives an empty list, and the last good copy is used instead.
 */
import { stripHtml } from "../physics-taxonomy";
import { classifyResearcher, subfieldOf } from "./classify";
import { normalizeEmail, normalizeTitle, toTitleCase } from "./india-physics";

export interface University {
  id: string;
  name: string;
  city: string;
  country: string;
  country_code: string;
  lat: number;
  lng: number;
  website: string;
}

export interface Directory {
  at: University;
  url: string;
  /** Number of pages, read as `?page=0`, `?page=1`, … */
  pages?: number;
  firstPage?: number;
  /** Left out when the page covers several fields: the topics decide then. */
  field?: string;
  /** Only the part of the page between these two is read. */
  from?: string | RegExp;
  to?: string | RegExp;
  card: string | RegExp;
  name: RegExp;
  /** A pattern, or the post itself when the page lists one rank only. */
  title: RegExp | string;
  link?: RegExp;
  topics?: RegExp;
  /** Helps to find the field of a person when the page covers several. */
  department?: RegExp;
  /** What to call people for whom the page names no post. */
  untitled?: string;
  /** Addresses are "family.given@…", which settles the order of a name. */
  familyFirstInEmail?: boolean;
  /** Names are written family name first, without a comma. */
  familyFirst?: boolean;
}

export interface DirectoryPerson {
  name: string;
  title: string;
  email: string | null;
  facultyUrl: string;
  /** Their own page; null when the directory has none. */
  labUrl: string | null;
  researchTopics: string | null;
  field: string;
  /** Null when the page says nothing about their topics. */
  subfield: string | null;
}

const uni = (
  id: string, name: string, city: string, country: string, lat: number, lng: number, website: string
): University => ({
  id, name, city, country, country_code: id.slice(0, 2).toUpperCase(), lat, lng, website,
});

const TOKYO = uni("jp:utokyo", "University of Tokyo", "Tokyo", "Japan", 35.7128, 139.762, "https://www.u-tokyo.ac.jp/en/");
const KYOTO = uni("jp:kyoto", "Kyoto University", "Kyoto", "Japan", 35.0262, 135.7808, "https://www.kyoto-u.ac.jp/en");
const OSAKA = uni("jp:osaka", "Osaka University", "Osaka", "Japan", 34.8224, 135.5245, "https://www.osaka-u.ac.jp/en");
const TOHOKU = uni("jp:tohoku", "Tohoku University", "Sendai", "Japan", 38.2554, 140.8392, "https://www.tohoku.ac.jp/en/");
const NAGOYA = uni("jp:nagoya", "Nagoya University", "Nagoya", "Japan", 35.1549, 136.9665, "https://en.nagoya-u.ac.jp/");
const KYUSHU = uni("jp:kyushu", "Kyushu University", "Fukuoka", "Japan", 33.5977, 130.2146, "https://www.kyushu-u.ac.jp/en/");
const HOKKAIDO = uni("jp:hokkaido", "Hokkaido University", "Sapporo", "Japan", 43.0743, 141.3406, "https://www.global.hokudai.ac.jp/");
const TSUKUBA = uni("jp:tsukuba", "University of Tsukuba", "Tsukuba", "Japan", 36.1107, 140.1014, "https://www.tsukuba.ac.jp/en/");
const KEIO = uni("jp:keio", "Keio University", "Yokohama", "Japan", 35.5555, 139.6547, "https://www.keio.ac.jp/en/");
const TUS = uni("jp:tus", "Tokyo University of Science", "Tokyo", "Japan", 35.6994, 139.7414, "https://www.tus.ac.jp/en/");
const NII = uni("jp:nii", "National Institute of Informatics", "Tokyo", "Japan", 35.6926, 139.7583, "https://www.nii.ac.jp/en/");
const HIROSHIMA = uni("jp:hiroshima", "Hiroshima University", "Higashihiroshima", "Japan", 34.4026, 132.7134, "https://www.hiroshima-u.ac.jp/en");
const KINDAI = uni("jp:kindai", "Kindai University", "Higashiosaka", "Japan", 34.6512, 135.5889, "https://www.kindai.ac.jp/english/");
const OIST = uni("jp:oist", "Okinawa Institute of Science and Technology", "Onna, Okinawa", "Japan", 26.4626, 127.8313, "https://www.oist.jp/");

const MIT = uni("us:mit", "Massachusetts Institute of Technology", "Cambridge, MA", "United States", 42.3601, -71.0942, "https://www.mit.edu/");
const CORNELL = uni("us:cornell", "Cornell University", "Ithaca", "United States", 42.4534, -76.4735, "https://www.cornell.edu/");
const PRINCETON = uni("us:princeton", "Princeton University", "Princeton", "United States", 40.3431, -74.6551, "https://www.princeton.edu/");
const ILLINOIS = uni("us:illinois", "University of Illinois Urbana-Champaign", "Urbana", "United States", 40.102, -88.2272, "https://illinois.edu/");
const UCSD = uni("us:ucsd", "University of California, San Diego", "La Jolla", "United States", 32.8801, -117.234, "https://ucsd.edu/");
const STANFORD = uni("us:stanford", "Stanford University", "Stanford", "United States", 37.4275, -122.1697, "https://www.stanford.edu/");
const BERKELEY = uni("us:uc-berkeley", "UC Berkeley", "Berkeley", "United States", 37.8719, -122.2585, "https://www.berkeley.edu/");
const YALE = uni("us:yale", "Yale University", "New Haven", "United States", 41.3163, -72.9223, "https://www.yale.edu/");
const CHICAGO = uni("us:uchicago", "University of Chicago", "Chicago", "United States", 41.7886, -87.5987, "https://www.uchicago.edu/");
const WASHINGTON = uni("us:uw", "University of Washington", "Seattle", "United States", 47.6553, -122.3035, "https://www.washington.edu/");
const TORONTO = uni("ca:utoronto", "University of Toronto", "Toronto", "Canada", 43.6629, -79.3957, "https://www.utoronto.ca/");
const CAMBRIDGE = uni("gb:cambridge", "University of Cambridge", "Cambridge", "United Kingdom", 52.2043, 0.1218, "https://www.cam.ac.uk/");
const OXFORD = uni("gb:oxford", "University of Oxford", "Oxford", "United Kingdom", 51.7548, -1.2544, "https://www.ox.ac.uk/");
const IMPERIAL = uni("gb:imperial", "Imperial College London", "London", "United Kingdom", 51.4988, -0.1749, "https://www.imperial.ac.uk/");
const ETH = uni("ch:ethz", "ETH Zurich", "Zurich", "Switzerland", 47.3763, 8.5477, "https://ethz.ch/en.html");
const EPFL = uni("ch:epfl", "EPFL", "Lausanne", "Switzerland", 46.5191, 6.5668, "https://www.epfl.ch/en/");
const NUS = uni("sg:nus", "National University of Singapore", "Singapore", "Singapore", 1.2966, 103.7764, "https://nus.edu.sg/");
const HKU = uni("hk:hku", "University of Hong Kong", "Hong Kong", "Hong Kong", 22.283, 114.1371, "https://www.hku.hk/");

const PHYSICS = "Physics";
const CHEMISTRY = "Chemistry";
const MATHS = "Mathematics";
const COMPUTING = "Computer Science";
const BIOLOGY = "Biology & Life Sciences";
const EARTH = "Earth & Climate Science";

const H = (n: string) => new RegExp(`<h${n}[^>]*>([\\s\\S]*?)</h${n}>`, "i");

// Three lists on one page, one for each rank.
const kyotoMaths = (title: string, from: RegExp): Directory => ({
  at: KYOTO, url: "https://www.math.kyoto-u.ac.jp/en/people/faculty", field: MATHS,
  from, to: "<h2>", card: "<li>", name: /display-name-en">([\s\S]*?)<\/a>/i, title, topics: /specialty-area-en">([\s\S]*?)<\/div>\s*<\/div>/i,
});

const hiroshima = (program: string, field: string): Directory => ({
  at: HIROSHIMA, url: `https://www.hiroshima-u.ac.jp/en/adse/staff/${program}`, field,
  card: /<li[^>]*>(?=(?:<[^>]+>)*[^<]*(?:Prof|Lecturer))/, name: /(<a[\s\S]*?<\/a>)/i, title: /^([\s\S]*?)<a/i,
});

export const DIRECTORIES: Directory[] = [
  // Japan
  kyotoMaths("Professor", /<h2>\s*professor/i),
  kyotoMaths("Associate Professor", /<h2>\s*associate professor/i),
  kyotoMaths("Assistant Professor", /<h2>\s*assistant professor/i),
  ...[1, 2, 3, 4, 5, 6, 7].map((n): Directory => ({
    at: NAGOYA, url: `https://www.math.nagoya-u.ac.jp/en/people/faculty-0${n}.html`, field: MATHS,
    card: '<th colspan="3" class="name">', name: /^([\s\S]*?)<\/a>/i, title: /class="position">([\s\S]*?)<\/span>/i,
  })),
  { at: NII, url: "https://www.nii.ac.jp/en/faculty/list/professors", field: COMPUTING, familyFirst: true,
    card: /<li>(?=<a href="\/en\/faculty\/)/, name: /^(<a[\s\S]*?<\/a>)/i, title: /<br[^>]*>\s*\(([^,)]*)/i, topics: /<br[^>]*>\s*\([^,)]*,([^)]*)\)/i },
  hiroshima("physics", PHYSICS),
  hiroshima("quantum-matter", PHYSICS),
  hiroshima("chemistry", CHEMISTRY),
  hiroshima("applied-chemistry", CHEMISTRY),
  hiroshima("mathematics", MATHS),
  hiroshima("informatics-and-data-science", COMPUTING),
  hiroshima("earth-and-planetary-systems-science", EARTH),
  { at: TOKYO, url: "https://www.i.u-tokyo.ac.jp/edu/course/cs/members_e.shtml", field: COMPUTING,
    card: "<tr", name: /<td[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i, title: /<td[^>]*>([\s\S]*?)<a/i, topics: /<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: TOKYO, url: "https://www.icrr.u-tokyo.ac.jp/en/staffs/", field: PHYSICS,
    card: /<div class="c_member__wrap /, name: /c_member__japname[^>]*>([\s\S]*?)<\/p>/i, title: /c_member__info[^>]*>([\s\S]*?)<\/p>/i },
  { at: TOKYO, url: "https://www.iis.u-tokyo.ac.jp/en/research/staff/", familyFirst: true,
    card: /<div class="item-staff"/, name: /item-staff__name[^>]*>([\s\S]*?)<\/span>/i, title: /item-staff__post[^>]*>([\s\S]*?)<\/span>/i, topics: /item-staff__post[^>]*>[\s\S]*?<\/span>([\s\S]*?)<\/a>/i },
  { at: KYOTO, url: "https://www.i.kyoto-u.ac.jp/en/faculty/professor/", field: COMPUTING,
    card: 'class="listLink__item"', name: /<a[^>]*>([^</]+)\//i, title: /<a[^>]*>[^</]+\/([^<]+)</i },
  { at: KYOTO, url: "https://www.icems.kyoto-u.ac.jp/en/people/",
    card: 'class="c-card-people-thmb__item', name: /__name">([\s\S]*?)<\/h3>/i, title: /__position">([\s\S]*?)<\/p>/i, topics: /__theme">([\s\S]*?)<\/p>/i },
  { at: KYOTO, url: "https://www.kurims.kyoto-u.ac.jp/en/list-01.html", field: MATHS,
    card: '<p class="name-le">', name: /^([\s\S]*?)<\/a>/i, title: /<\/a>([\s\S]*?)<\/p>/i },
  { at: OSAKA, url: "https://www.fbs.osaka-u.ac.jp/en/research_group/", field: BIOLOGY, familyFirst: true,
    card: "<li>", name: /listLab-name">(?:[^<]*?Prof\. )?([^<]+)</i, title: /listLab-name">([^<]+)</i, topics: /listLab-keyword">([\s\S]*?)<\/div>/i },
  { at: TOHOKU, url: "https://www.phys.tohoku.ac.jp/academic-staff-en/", field: PHYSICS,
    card: '<th class="th01">', name: /<dd>([\s\S]*?)<\/dd>/i, title: /<dt>([\s\S]*?)<\/dt>/i, link: /href="(https?:\/\/(?!researchmap|tohoku\.elsevierpure)[^"]+)"[^>]*>\s*Web site/i, topics: /class="td04"[^>]*>([\s\S]*?)<\/td>/i },
  { at: NAGOYA, url: "https://www.phys.nagoya-u.ac.jp/en/about/faculty.html", field: PHYSICS,
    card: "<dt>", name: /^([\s\S]*?)<\/dt>/i, title: /<dd>([\s\S]*?)<\/dd>/i },
  { at: NAGOYA, url: "https://www.chem.nagoya-u.ac.jp/en/staff/", field: CHEMISTRY,
    card: '<div class="row">', name: /class="name">([\s\S]*?)<\/div>/i, title: /class="title">([\s\S]*?)<\/div>/i, familyFirstInEmail: true },
  { at: KYUSHU, url: "https://www.sci.kyushu-u.ac.jp/e/about/list.html",
    card: /<tr[^>]*>/, name: /<td[^>]*>([\s\S]*?)<\/td>/i, title: /\[([^\]]*)\]/, topics: /\]\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: KYUSHU, url: "https://www.math.kyushu-u.ac.jp/teachers/en/", field: MATHS,
    from: /title-level4-en is-sp">\s*Professor/, to: /title-level4-en is-sp">\s*Associate/, card: '<li class="list-teachers__item">', name: /<strong[^>]*>([\s\S]*?)<\/strong>/i, title: "Professor", topics: /<\/strong>([\s\S]*?)<\/a>/i },
  { at: KYUSHU, url: "https://www.math.kyushu-u.ac.jp/teachers/en/", field: MATHS,
    from: /title-level4-en is-sp">\s*Associate Professor/, to: /title-level4-en is-sp">\s*Assis/, card: '<li class="list-teachers__item">', name: /<strong[^>]*>([\s\S]*?)<\/strong>/i, title: "Associate Professor", topics: /<\/strong>([\s\S]*?)<\/a>/i },
  { at: HOKKAIDO, url: "https://www.ist.hokudai.ac.jp/eng/staff/", field: COMPUTING, familyFirst: true,
    card: "<tr>", name: /(<a href="[^"]*person[\s\S]*?<\/a>)/i, title: /person_ID[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i, link: /href="([^"]*person[^"]*)"/i, topics: /<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: HOKKAIDO, url: "https://www2.sci.hokudai.ac.jp/dept/math/en/researcher", field: MATHS, familyFirst: true,
    card: /<(?:li|article|div)[^>]*researcher_category/, name: /title__name">([\s\S]*?)<\/span>/i, title: /title__position">([\s\S]*?)<\/span>/i, topics: /__value">([\s\S]*?)<\/dd>/i },
  { at: TSUKUBA, url: "https://www.cs.tsukuba.ac.jp/english/faculties.html", field: COMPUTING, familyFirst: true,
    from: 'id="1"', to: /Visiting Professors|id="2"/, card: "<th", name: /(<a[\s\S]*?<\/a>)/i, title: "Faculty member", topics: /<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: KEIO, url: "https://www.keio.ac.jp/en/st/faculty/",
    pages: 50, firstPage: 1,
    card: /(?=<a class="_cardBase)/, name: H("2"), title: /_affiliations[^>]*>([\s\S]*?)(?:\/|<\/div>)/i, topics: /_fields[^>]*>\s*(?:Specialty\s*:)?([\s\S]*?)<\/div>/i, department: /_affiliations[^>]*>([\s\S]*?)(?:\/|<\/div>)/i },
  { at: TUS, url: "https://www.tus.ac.jp/en/grad/ri/phy.html", field: PHYSICS, familyFirst: true,
    card: /<tr[^>]*>/, name: /(<a[^>]*RIJIA[\s\S]*?<\/a>)/i, title: /RIJIA[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i, topics: /RIJIA[\s\S]*?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: TUS, url: "https://www.tus.ac.jp/en/grad/ri/math.html", field: MATHS, familyFirst: true,
    card: /<tr[^>]*>/, name: /(<a[^>]*RIJIA[\s\S]*?<\/a>)/i, title: /RIJIA[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i, topics: /RIJIA[\s\S]*?<\/td>\s*<td[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/i },
  { at: KINDAI, url: "https://www.kindai.ac.jp/science-engineering/english/education/teachers/undergraduate/department_science_physics.html", field: PHYSICS, familyFirst: true,
    card: '<div class="module_column">', name: /<h4 class="name">([\s\S]*?)<\/h4>/i, title: /Position<\/dt>\s*<dd>([\s\S]*?)<\/dd>/i, topics: /<h5[^>]*>([\s\S]*?)<\/h5>/i },
  { at: OIST, url: "https://www.oist.jp/research/faculty-members", pages: 6,
    card: /(?=<a href="\/research\/research-units\/)/, name: /<budoux-ja>([\s\S]*?)<\/budoux-ja>/i, title: /<\/budoux-ja>\s*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i, topics: /<\/budoux-ja>\s*<\/div>\s*<div[^>]*>[\s\S]*?<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/i },

  // United States
  { at: MIT, url: "https://math.mit.edu/directory/faculty/", field: MATHS,
    card: '<div class="person">', name: /class="name">([\s\S]*?)<\/div>/i, title: /class="title">([\s\S]*?)<\/div>/i },
  { at: MIT, url: "https://chemistry.mit.edu/faculty/", field: CHEMISTRY,
    card: '<header class="entry-header">', name: H("2"), title: /profile-landing-title">([\s\S]*?)<\/div>/i, topics: /single-profile-description">([\s\S]*?)<\/div>/i },
  { at: MIT, url: "https://biology.mit.edu/faculty-and-research/faculty/", field: BIOLOGY,
    card: 'class="profile-item"', name: H("3"), title: /profile-landing-title'>([\s\S]*?)<\/p>/i, untitled: "Faculty member", topics: /profile-description'>([\s\S]*?)<\/p>/i },
  { at: MIT, url: "https://eaps.mit.edu/people/faculty/", field: EARTH,
    card: "<article", name: H("3"), title: /faculty-tease__role[^>]*>([\s\S]*?)<\/span>/i, topics: /faculty-tease__summary">([\s\S]*?)<\/p>/i },
  { at: MIT, url: "https://www.eecs.mit.edu/role/faculty/", field: COMPUTING,
    card: '<a class="people-index-image"', name: H("5"), title: /<\/h5>\s*<p>([\s\S]*?)<\/p>/i, topics: /people-research">([\s\S]*?)<\/div>/i },
  { at: CORNELL, url: "https://physics.cornell.edu/faculty", field: PHYSICS,
    card: '<article class="person-card"', name: H("2"), title: /class="person-title">([\s\S]*?)<\/p>/i, topics: /class="person-departments">([\s\S]*?)<\/p>/i },
  { at: PRINCETON, url: "https://www.cs.princeton.edu/people/faculty", field: COMPUTING,
    card: '<div class="custom_card">', name: H("3"), title: /class="position">([\s\S]*?)<\/div>/i, topics: /class="research_areas">([\s\S]*?)<\/div>/i },
  { at: PRINCETON, url: "https://www.math.princeton.edu/people", field: MATHS,
    card: '<div class="person-card">', name: /class="person-card__name">([\s\S]*?)<\/a>/i, title: /class="person-card__title">([\s\S]*?)<\/div>/i },
  { at: ILLINOIS, url: "https://physics.illinois.edu/people/directory/faculty", field: PHYSICS,
    card: /<div class="item person/, name: /class="name">([\s\S]*?)<\/div>/i, title: /class="title">([\s\S]*?)<\/div>/i, topics: /class="area">([\s\S]*?)<\/div>/i },
  { at: UCSD, url: "https://physics.ucsd.edu/people/faculty", field: PHYSICS,
    card: '<div class="col-sm-3 mb-4">', name: H("4"), title: H("5") },
  { at: STANFORD, url: "https://chemistry.stanford.edu/people/faculty", field: CHEMISTRY,
    card: /(?=<h3><a href="\/people\/)/, name: H("3"), title: /hs-person-title">([\s\S]*?)<\/div>/i, topics: /hs-person-research">([\s\S]*?)<\/ul>/i },
  { at: STANFORD, url: "https://mathematics.stanford.edu/people/faculty-lecturers", field: MATHS,
    card: '<div class="hb-card__content">', name: H("2"), title: /hs-person-title">([\s\S]*?)<\/em>/i },
  { at: STANFORD, url: "https://www.cs.stanford.edu/people/faculty", field: COMPUTING,
    card: '<div class="su-card__contents">', name: H("3"), title: /<\/h3>([\s\S]*?)<\/div>/i },
  { at: BERKELEY, url: "https://chemistry.berkeley.edu/faculty/chem", field: CHEMISTRY,
    card: '<div class="content col-md-12">', name: H("2"), title: /person-title[\s\S]*?field-item even">([\s\S]*?)<\/div>/i },
  { at: BERKELEY, url: "https://math.berkeley.edu/people/faculty", field: MATHS,
    card: '<div class="content col-md-12">', name: H("2"), title: /person-title[\s\S]*?field-item even">([\s\S]*?)<\/div>/i, topics: /person-dept[^>]*>([\s\S]*?)<\/a>/i },
  { at: YALE, url: "https://chem.yale.edu/people/faculty", field: CHEMISTRY,
    card: '<li class="reference-card">', name: H("2"), title: /__subheading">([\s\S]*?)<\/div>/i },
  { at: YALE, url: "https://math.yale.edu/people/faculty", field: MATHS,
    card: '<li class="reference-card">', name: H("2"), title: /__subheading">([\s\S]*?)<\/div>/i },
  { at: CHICAGO, url: "https://mathematics.uchicago.edu/people/", field: MATHS,
    card: '<li class="mix', name: /<h3>\s*<span>([\s\S]*?)<\/span>/i, title: /<b>([\s\S]*?)<\/b>/i },
  { at: CHICAGO, url: "https://cs.uchicago.edu/people/uchicago-faculty/full-time-faculty/", field: COMPUTING,
    card: '<div class="card card--person">', name: H("3"), title: /card__position">([\s\S]*?)<\/div>/i },
  { at: WASHINGTON, url: "https://chem.washington.edu/people/faculty", field: CHEMISTRY,
    card: '<div class="details">', name: H("3"), title: /field-job-title">([\s\S]*?)<\/strong>/i },
  { at: WASHINGTON, url: "https://math.washington.edu/people/faculty", field: MATHS,
    card: '<div class="details">', name: H("3"), title: /field-job-title">([\s\S]*?)<\/strong>/i },
  { at: WASHINGTON, url: "https://www.cs.washington.edu/people/faculty-members/", field: COMPUTING,
    card: /(?=<a href="https:\/\/www\.cs\.washington\.edu\/people\/faculty\/[^"]+" aria-label="Read the bio)/, name: /^(<a[\s\S]*?<\/a>)/i, title: /<p class="elementor-heading-title[^>]*>([\s\S]*?)<\/p>/i },

  // Canada, Europe, Asia
  { at: TORONTO, url: "https://www.physics.utoronto.ca/members/?m_type=faculty", pages: 4, firstPage: 1, field: PHYSICS,
    card: /(?=<a class="text-base font-medium[^"]*" href="\/members\/)/, name: /^(<a[\s\S]*?<\/a>)/i, title: /<div class="text-sm font-medium[^>]*>([\s\S]*?)<\/div>/i },
  { at: TORONTO, url: "https://web.cs.toronto.edu/people/faculty-directory", field: COMPUTING,
    from: 'id="researchstream"', to: 'id="teachingstream"', card: /<tr[^>]*>/, name: /<td[^>]*>([\s\S]*?)<br/i, title: /<td[^>]*>[\s\S]*?<br[^>]*>([\s\S]*?)<\/td>/i, topics: /Research Areas:([\s\S]*?)(?:<br|<\/td>)/i },
  { at: CAMBRIDGE, url: "https://www.ch.cam.ac.uk/staff/academic-senior-staff", field: CHEMISTRY,
    card: '<div class="academic-staff-teaser', name: H("3"), title: /field-job-title">([\s\S]*?)<\/div>/i, topics: /field-primary-rig">([\s\S]*?)<\/div>/i },
  { at: CAMBRIDGE, url: "https://www.cst.cam.ac.uk/people/academic.html", field: COMPUTING,
    card: '<td class="name">', name: /^([\s\S]*?)<\/td>/i, title: "Academic staff" },
  { at: CAMBRIDGE, url: "https://www.dpmms.cam.ac.uk/people/academic", field: MATHS,
    card: "<div class='staff-teaser-title'>", name: /^([\s\S]*?)<\/a>/i, title: "Academic staff", topics: /field-research-group[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<\/div>/i },
  { at: OXFORD, url: "https://www.physics.ox.ac.uk/our-people", pages: 90, field: PHYSICS,
    card: '<article class="profile', name: /hrf-name[^>]*>([\s\S]*?)<\/div>/i, title: /job-title-output[^>]*>([\s\S]*?)<\/div>/i },
  { at: OXFORD, url: "https://www.cs.ox.ac.uk/people/faculty.html", field: COMPUTING,
    card: '<li itemscope="itemscope"', name: /itemprop="name">([\s\S]*?)<\/span>/i, title: /list-unbulleted-extra">([\s\S]*?)<\/span>/i },
  { at: OXFORD, url: "https://www.maths.ox.ac.uk/people/find/list", field: MATHS,
    from: "<h3>Academic Faculty</h3>", to: "<h3>", card: "<li>", name: /(<a[\s\S]*?<\/a>)/i, title: "Academic staff" },
  { at: IMPERIAL, url: "https://www.imperial.ac.uk/physics/research/staff/", field: PHYSICS,
    card: /<div class="item col/, name: /<strong>([\s\S]*?)<\/strong>/i, title: /<\/strong>([\s\S]*?)<\/p>/i },
  { at: ETH, url: "https://inf.ethz.ch/people/faculty/faculty.html", field: COMPUTING,
    card: '<div class="textimage basecomponent">', name: /<p>\s*<b>([\s\S]*?)<\/b>/i, title: /<\/b>([\s\S]*?)<\/p>/i, link: /href="(https?:\/\/(?!cms-author)[^"]+)"/i, topics: /<\/p>\s*<p>([\s\S]*?)<\/p>/i },
  { at: EPFL, url: "https://www.epfl.ch/schools/sb/research/iphys/professeurs/", field: PHYSICS,
    card: '<div class="card">', name: H("3"), title: /<dd>([\s\S]*?)<\/dd>/i },
  { at: EPFL, url: "https://www.epfl.ch/schools/ic/about/faculty-members/", field: COMPUTING,
    card: /(?=<a class="contact-list-item" href="https:\/\/people)/, name: /itemprop="name"\s*>([\s\S]*?)<\/a/i, title: /itemprop="jobTitle">([\s\S]*?)<\/p>/i },
  { at: NUS, url: "https://www.physics.nus.edu.sg/staff/faculty/", field: PHYSICS, familyFirst: true,
    card: /(?=<a href="https:\/\/www\.physics\.nus\.edu\.sg\/faculty\/)/, name: H("5"), title: H("6") },
  { at: NUS, url: "https://www.math.nus.edu.sg/people/regular-faculty/", field: MATHS, familyFirst: true,
    card: '<div class="people">', name: H("5"), title: /class="designation">([\s\S]*?)<\/p>/i, topics: /Research:<\/b>([\s\S]*?)<\/p>/i, link: /href="(https:\/\/discovery\.nus\.edu\.sg[^"]+)"/i },
  { at: NUS, url: "https://chemistry.nus.edu.sg/our-people-2/", field: CHEMISTRY, familyFirst: true,
    card: '<div class="c-list4-content">', name: H("5"), title: /<h6>([\s\S]*?)(?:<br|<\/h6>)/i, topics: /\(([^()]{8,})\)/ },
  { at: HKU, url: "https://www.physics.hku.hk/people/academic_staff/", field: PHYSICS,
    card: /<div class="child_loop2/, name: /class="intitle">([\s\S]*?)<\/div>/i, title: /class="subtitle2">([\s\S]*?)<\/div>/i },
];

/** Drops what the patterns above do not need, so they stay short. */
export function simplifyHtml(html: string): string {
  return html
    .replace(
      /<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<noscript[\s\S]*?<\/noscript>/gi,
      ""
    )
    .replace(/ (?:srcset|style|data-(?!link)[\w-]+|sizes|src)=("[^"]*"|'[^']*')/gi, "")
    .replace(/\s+/g, " ");
}

const capitalise = (word: string) =>
  word.replace(/[^\s\-'’.]+/g, (w) =>
    w.length > 1 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w
  );

export function personName(raw: string, familyFirst = false): string | null {
  let name = stripHtml(raw)
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[*☆†‡]/g, " ")
    .replace(/[（(［\[【][^)）\]］】]*[)）\]］】]/g, " ")
    .replace(/[\u3040-\u30ff\u3400-\u9fff]+/g, " ")
    .replace(/^(?:\s*(?:(?:Assoc|Assist)(?:\.|iate|ant)? ?Prof(?:\.|essor)|Prof(?:\.|essor)?|Dr\.?|Mrs?\.|Ms\.|Sir|Dame)(?=\s))+/i, "")
    .replace(/,?\s+(?:FRS|FRSC|FREng|FRSE|OBE|CBE|MBE|Ph\.?D\.?|M\.?D\.?|KC|FBA|FMedSci)(?=\b|,|$)\.?/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const comma = name.match(/^([^,]+),\s*([^,]+)$/);
  if (comma) {
    name = `${comma[2]} ${comma[1]}`;
  } else if (familyFirst && /^[A-Z]/.test(name)) {
    const words = name.split(" ");
    const capitals = words.filter((w) => w.length > 1 && w === w.toUpperCase());
    // "TANAKA Ken": the family name is the part in capitals, or else the first word.
    const lead = capitals.length && capitals.length < words.length
      ? (words[0] === words[0].toUpperCase() ? words.findIndex((w) => w !== w.toUpperCase()) : 0)
      : 1;
    if (words.length > 1) name = [...words.slice(lead), ...words.slice(0, lead)].join(" ");
  }
  name = capitalise(toTitleCase(name.trim()));
  if (name.length < 4 || name.length > 60 || !name.includes(" ") || /[\d@:/]/.test(name)) return null;
  return name;
}

/** The post, or null for people who do not take on students: emeriti, visitors, teaching staff. */
export function facultyTitle(raw: string, country: string): string | null {
  const text = stripHtml(raw);
  if (/emerit|visiting|adjunct|retired|former|honorary|courtesy|affiliate|in memoriam|teaching|of (?:the )?practice|instruct|assistant to/i.test(text)) return null;
  const northAmerica = country === "US" || country === "CA";
  if (/prof/i.test(text)) return normalizeTitle(text.replace(/\bassoc\. ?prof/i, "Associate prof").replace(/\bassist\. ?prof/i, "Assistant prof").replace(/\bprof\b\.?/i, "Professor"));
  if (!northAmerica && /\b(?:lecturer|reader)\b/i.test(text)) return /reader/i.test(text) ? "Reader" : /senior/i.test(text) ? "Senior Lecturer" : "Lecturer";
  if (/principal investigator|group leader/i.test(text)) return "Principal Investigator";
  return null;
}

const first = (pattern: RegExp | undefined, text: string) => {
  const found = pattern ? text.match(pattern)?.[1] : undefined;
  return found === undefined ? "" : found;
};

export function readDirectory(spec: Directory, html: string, pageUrl = spec.url): DirectoryPerson[] {
  let page = simplifyHtml(html);
  const cut = (mark: string | RegExp) => {
    const at = typeof mark === "string" ? page.indexOf(mark) : page.search(mark);
    return at;
  };
  if (spec.from) {
    const at = cut(spec.from);
    if (at < 0) return [];
    page = page.slice(at + 4);
  }
  if (spec.to) {
    const at = cut(spec.to);
    if (at >= 0) page = page.slice(0, at);
  }
  const people = new Map<string, DirectoryPerson>();
  const cards = page.split(spec.card).slice(1);
  // The last card runs on into the page footer; no card is longer than the others.
  const longest = Math.max(...cards.slice(0, -1).map((c) => c.length), 0);
  if (longest) cards.push(cards.pop()!.slice(0, longest));
  for (const card of cards) {
    const email = personalEmail(first(/mailto:([^"'?]+)/i, card));
    let name = personName(first(spec.name, card), spec.familyFirst);
    if (name && email && spec.familyFirstInEmail) {
      const [one, two, ...more] = name.toLowerCase().split(" ");
      if (!more.length && email.toLowerCase().startsWith(`${one}.${two}`)) name = name.split(" ").reverse().join(" ");
    }
    if (!name || people.has(name)) continue;
    const post = typeof spec.title === "string" ? "" : first(spec.title, card);
    const title =
      typeof spec.title === "string" ? spec.title
      : !post && spec.untitled ? (/emerit|in memoriam/i.test(card) ? null : spec.untitled)
      : facultyTitle(post, spec.at.country_code);
    if (!title) continue;

    let link = pageUrl;
    const href = spec.link ? first(spec.link, card) : (card.match(/<a [^>]*?href=["']([^"'#]*)["']/i)?.[1] ?? "");
    if (href && !/^(?:mailto|tel|javascript):/i.test(href)) {
      try {
        const url = new URL(href.replace(/&amp;/g, "&").trim(), pageUrl);
        if (/^https?:$/.test(url.protocol)) link = url.href;
      } catch {
        // a broken link on their page: point to the directory
      }
    }
    const topics = stripHtml(first(spec.topics, card).replace(/<\/(?:a|li|div|p|span)>/gi, ", "))
      .replace(/^(?:[\s,:;]|Research(?: areas?)?:|More details)+|[\s,;]+$/gi, "")
      .replace(/(?:\s*,\s*)+/g, ", ")
      .slice(0, 300);
    const words = [...new Set(topics.split(/[,;/]/).map((t) => t.trim()).filter(Boolean))];
    const found = spec.field
      ? { field: spec.field, subfield: subfieldOf(spec.field, words) }
      : classifyResearcher(spec.department ? stripHtml(first(spec.department, card)) : topics, words, 1);
    if (!found) continue;
    people.set(name, {
      name,
      title,
      email,
      facultyUrl: link,
      labUrl: link === pageUrl || /\.pdf$/i.test(link) ? null : link,
      researchTopics: topics || null,
      ...found,
    });
  }
  // The same address on several cards is a copying mistake on their page:
  // it belongs to the person whose name is in it.
  const list = [...people.values()];
  for (const p of list) {
    const others = list.some((o) => o !== p && p.email && o.email === p.email);
    const local = p.email?.split("@")[0].toLowerCase() ?? "";
    if (others && !p.name.toLowerCase().split(/[\s-]+/).some((w) => w.length > 2 && local.includes(w))) p.email = null;
  }
  return list;
}

function personalEmail(raw: string): string | null {
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // not encoded
  }
  const email = normalizeEmail(text);
  return email && !/(?:admissions|office|outreach|webmaster|enquir|inquir|info|contact|reception)[\w.-]*@/i.test(email) ? email : null;
}

/** The pages of a directory in order, until one has nobody on it. */
export async function fetchDirectory(
  spec: Directory,
  get: (url: string) => Promise<string | null>
): Promise<DirectoryPerson[]> {
  const people = new Map<string, DirectoryPerson>();
  const start = spec.firstPage ?? 0;
  for (let n = 0; n < (spec.pages ?? 1); n++) {
    const url = new URL(spec.url);
    if (spec.pages && n > 0) url.searchParams.set("page", String(start + n));
    const html = await get(url.href);
    if (!html || simplifyHtml(html).split(spec.card).length < 2) break;
    const before = people.size;
    const onPage = readDirectory(spec, html, url.href);
    for (const p of onPage) if (!people.has(p.name)) people.set(p.name, p);
    // Some sites answer a page number that does not exist with the first page.
    if (n > 0 && onPage.length && people.size === before) break;
  }
  return [...people.values()];
}

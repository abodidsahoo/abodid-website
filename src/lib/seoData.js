import { getCanonicalPageUrl } from "./urlNormalization.js";
import { VAULT_BASE_PATH } from "./vault-paths.js";

const SITE_URL = "https://abodid.com";
const PERSON_ID = `${SITE_URL}/#abodid-sahoo`;

/**
 * @param {string} path
 * @returns {string}
 */
const siteUrlForPath = (path) => getCanonicalPageUrl(SITE_URL, path);

export const externalProfiles = {
    rca2023: "https://2023.rca.ac.uk/students/abodid-sahoo/",
    imdb: "https://www.imdb.com/name/nm12156894/",
    superprof:
        "https://www.superprof.co.uk/highly-experienced-video-production-professional-teaching-video-editing-and-colour-grading-all-levels-across-all-age-groups.html",
};

export const seoIdentity = {
    siteUrl: SITE_URL,
    personId: PERSON_ID,
    name: "Abodid Sahoo",
    email: "hello@abodid.com",
    indiaPhone: "+919439094370",
    ukPhone: "+447522258768",
    description:
        "Abodid Sahoo is a Royal College of Art (RCA), London alumnus (Apple Scholar), Photographer, Filmmaker, and Creative Director with deep cross-market expertise across London (UK) and India, developing research-driven visual narratives for global lifestyle, boutique hospitality, travel, and cultural brands.",
    sameAs: [
        "https://uk.linkedin.com/in/abodidsahoo",
        "https://www.instagram.com/abodid.sahoo",
        "https://github.com/abodidsahoo",
        "https://vimeo.com/abodidsahoo",
        "https://twitter.com/abodidsahoo",
        externalProfiles.rca2023,
        externalProfiles.imdb,
        externalProfiles.superprof,
    ].filter(Boolean),
};

export const royalCollegeOfArtJsonLd = {
    "@type": "CollegeOrUniversity",
    name: "Royal College of Art",
    alternateName: ["RCA", "Royal College of Art London"],
    url: "https://www.rca.ac.uk/",
    location: {
        "@type": "Place",
        name: "London, United Kingdom",
    },
};

export const cambridgeUniversityJsonLd = {
    "@type": "CollegeOrUniversity",
    name: "University of Cambridge",
    url: "https://www.cam.ac.uk/",
    location: {
        "@type": "Place",
        name: "Cambridge, United Kingdom",
    },
};

export const delhiUniversityJsonLd = {
    "@type": "CollegeOrUniversity",
    name: "University of Delhi",
    url: "https://www.du.ac.in/",
    location: {
        "@type": "Place",
        name: "New Delhi, India",
    },
};

export const nidAhmedabadJsonLd = {
    "@type": "CollegeOrUniversity",
    name: "National Institute of Design",
    alternateName: ["NID", "NID Ahmedabad", "National Institute of Design Ahmedabad"],
    url: "https://www.nid.edu/",
    location: {
        "@type": "Place",
        name: "Ahmedabad, Gujarat, India",
    },
};

export const nitRourkelaJsonLd = {
    "@type": "CollegeOrUniversity",
    name: "National Institute of Technology Rourkela",
    alternateName: ["NIT Rourkela", "NITR"],
    url: "https://www.nitrkl.ac.in/",
    location: {
        "@type": "Place",
        name: "Rourkela, Odisha, India",
    },
};

export const personJsonLd = () => ({
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": seoIdentity.personId,
    name: seoIdentity.name,
    url: seoIdentity.siteUrl,
    email: `mailto:${seoIdentity.email}`,
    telephone: [seoIdentity.indiaPhone, seoIdentity.ukPhone],
    description: seoIdentity.description,
    jobTitle:
        "Photographer, Filmmaker, Creative Director, and Researcher",
    alumniOf: [
        royalCollegeOfArtJsonLd,
        nidAhmedabadJsonLd,
        nitRourkelaJsonLd,
    ],
    affiliation: [
        royalCollegeOfArtJsonLd,
        cambridgeUniversityJsonLd,
        nidAhmedabadJsonLd,
        nitRourkelaJsonLd,
        delhiUniversityJsonLd,
    ],
    award: [
        "Apple Scholarship recipient at the Royal College of Art",
        "Royal College of Art MA Digital Direction alumnus",
        "Cultural Heritage Data School participant at Cambridge Digital Humanities (University of Cambridge)",
        "Visiting Lecturer & Workshop Lead at Royal College of Art, University of Cambridge, National Institute of Design (NID), National Institute of Technology (NIT), and Delhi University",
    ],
    knowsAbout: [
        "Digital Humanities",
        "Cambridge Digital Humanities",
        "Cultural Heritage Data",
        "Ethnographic Filmmaking",
        "Data-Driven Creative Direction",
        "AI in Art & Cultural Heritage",
        "Creative Project Management",
        "Creative Technology & Prototyping",
        "Boutique Hospitality & Destination Travel Photography",
        "High-Net-Worth Travel Documentation",
        "Cultural Institutions, Galleries & Museums",
        "Destination Fashion & Editorial Photography",
        "Research-Driven Visual Storytelling",
        "Academia-Industry Convergence",
        "London & European Creative Markets",
        "South Asian Cultural & Luxury Brand Strategy",
        "Cross-Market Visual Direction (UK & India)",
        "Royal College of Art",
        "National Institute of Design",
        "National Institute of Technology",
        "Obsidian & Cognitive Knowledge Architecture",
        "Obsidian Second Brain for Startup Founders & CEOs",
        "Obsidian Mentorship for Film Directors & PhD Researchers",
        "Obsidian Tutoring for High-Profile Creatives",
        "Executive Creative Director Knowledge Systems",
        "Personal CRM & Relationship Mapping in Obsidian",
        "Visual & Aesthetic Reference Management",
        "Executive Second Brain Architecture",
        "Zotero & Pandoc Academic Research Pipelines",
        "Screenwriting & Worldbuilding Knowledge Graphs",
        "AI-Assisted Research Workflows",
        "Filmmaking & Color Grading",
        "Visual Culture & Autoethnography",
    ],
    sameAs: seoIdentity.sameAs,
});

export const websiteJsonLd = () => ({
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${seoIdentity.siteUrl}/#website`,
    url: seoIdentity.siteUrl,
    name: "Abodid Sahoo",
    publisher: {
        "@id": seoIdentity.personId,
    },
});

/**
 * @param {string} path
 * @param {string} description
 */
export const profilePageJsonLd = (path, description) => ({
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${siteUrlForPath(path)}#profile`,
    url: siteUrlForPath(path),
    name: `${seoIdentity.name} - Profile`,
    description,
    mainEntity: {
        "@id": seoIdentity.personId,
    },
});

/**
 * @param {{ path: string; name: string; description: string; serviceType: string }} input
 */
export const serviceJsonLd = ({
    path,
    name,
    description,
    serviceType,
}) => ({
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${siteUrlForPath(path)}#service`,
    url: siteUrlForPath(path),
    name,
    description,
    serviceType,
    provider: {
        "@id": seoIdentity.personId,
    },
    areaServed: ["London", "United Kingdom", "India", "Global / Remote"],
    availableChannel: {
        "@type": "ServiceChannel",
        serviceUrl: siteUrlForPath("/contact"),
        servicePhone: [seoIdentity.indiaPhone, seoIdentity.ukPhone],
        serviceSmsNumber: seoIdentity.indiaPhone,
    },
});

/**
 * @param {{ path: string; name: string; description: string; price: string; currency?: string }} input
 */
export const courseJsonLd = ({
    path,
    name,
    description,
    price,
    currency = "INR",
}) => ({
    "@context": "https://schema.org",
    "@type": "Course",
    "@id": `${siteUrlForPath(path)}#course`,
    url: siteUrlForPath(path),
    name,
    description,
    provider: {
        "@id": seoIdentity.personId,
    },
    offers: {
        "@type": "Offer",
        price,
        priceCurrency: currency,
        availability: "https://schema.org/InStock",
        url: siteUrlForPath(path),
    },
    educationalLevel: [
        "Solo and independent founders",
        "Startup founders and builders",
        "Executive creative directors",
        "Film directors and screenwriters",
        "PhD researchers, postdocs, and academics",
        "Creative executives and authors",
        "Working professionals and serious learners",
    ],
    teaches: [
        "Obsidian vault setup",
        "Atomic note-taking",
        "Research workflows",
        "Tags, backlinks, graph view, and templates",
        "Writing from notes",
    ],
});

/**
 * @param {Array<{ name: string; path: string }>} items
 */
export const breadcrumbJsonLd = (items) => ({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: siteUrlForPath(item.path),
    })),
});

/**
 * @param {{ title: string; description: string; url: string; thumbnailUrl?: string; embedUrl?: string; contentUrl?: string; uploadDate?: string; categories?: string[]; roles?: string[] }} input
 */
export const videoObjectJsonLd = ({
    title,
    description,
    url,
    thumbnailUrl,
    embedUrl,
    contentUrl,
    uploadDate,
    categories,
    roles,
}) => ({
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${url}#video`,
    name: title,
    description: description || title,
    url,
    thumbnailUrl: thumbnailUrl ? [thumbnailUrl] : undefined,
    uploadDate: uploadDate || undefined,
    contentUrl: contentUrl || undefined,
    embedUrl: embedUrl || undefined,
    author: {
        "@id": seoIdentity.personId,
    },
    creator: {
        "@id": seoIdentity.personId,
    },
    genre: categories && categories.length > 0 ? categories : undefined,
    keywords: roles && roles.length > 0 ? roles : undefined,
});

/**
 * @param {{ title: string; description: string; url: string; pdfUrl?: string; publishedDate?: string; authors?: string[]; tags?: string[] }} input
 */
export const curatedResearchPaperJsonLd = ({
    title,
    description,
    url,
    pdfUrl,
    publishedDate,
    authors,
    tags,
}) => ({
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    "@id": `${url}#article`,
    headline: title,
    name: title,
    description: description || title,
    url,
    sameAs: pdfUrl || undefined,
    datePublished: publishedDate || undefined,
    author:
        authors && authors.length > 0
            ? authors.map((authorName) => ({
                  "@type": "Person",
                  name: authorName,
              }))
            : undefined,
    editor: {
        "@id": seoIdentity.personId,
    },
    maintainer: {
        "@id": seoIdentity.personId,
    },
    keywords: tags && tags.length > 0 ? tags : undefined,
    isPartOf: {
        "@type": "Collection",
        name: "Curated Research Papers",
        url: siteUrlForPath("/research-papers"),
        curator: {
            "@id": seoIdentity.personId,
        },
    },
});

/**
 * @param {{ title: string; description: string; url: string; dateModified?: string; datePublished?: string }} input
 */
export const vaultNoteJsonLd = ({
    title,
    description,
    url,
    dateModified,
    datePublished,
}) => ({
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    headline: title,
    description,
    mainEntityOfPage: url,
    author: {
        "@id": seoIdentity.personId,
    },
    dateModified: dateModified || undefined,
    datePublished: datePublished || undefined,
    isPartOf: {
        "@type": "Collection",
        name: "Obsidian Vault",
        url: siteUrlForPath(VAULT_BASE_PATH),
    },
});

/**
 * @param {{ title: string; description: string; url: string; image?: string; dateCreated?: string; dateModified?: string; keywords?: string[] }} input
 */
export const creativeWorkJsonLd = ({
    title,
    description,
    url,
    image,
    dateCreated,
    dateModified,
    keywords,
}) => ({
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": `${url}#work`,
    name: title,
    description,
    url,
    image: image ? [image] : undefined,
    dateCreated: dateCreated || undefined,
    dateModified: dateModified || undefined,
    creator: {
        "@id": seoIdentity.personId,
    },
    keywords: keywords && keywords.length > 0 ? keywords : undefined,
});

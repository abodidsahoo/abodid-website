import { supabase } from '../supabaseClient';
import { isSupabaseConfigured } from './utils';
import { researchPresentation } from '../researchPresentation.js';
import type { Project, PhotographyProject, PhotographyFrame, BlogPost, Film, ResearchPaper, WorkExperience, ServiceItem } from './types';
import { featuredPhotography as mockPhotography, recentPosts as mockPosts } from '../../utils/mockData';
import photographyCloudflare from '../../data/photographyCloudflare.generated.json';

const normalizeImageUrl = (value: unknown): string =>
    typeof value === 'string' ? value.trim() : '';

const normalizeGalleryImages = (value: unknown): string[] =>
    Array.isArray(value)
        ? value
              .map((entry: any) =>
                  typeof entry === 'string'
                      ? normalizeImageUrl(entry)
                      : normalizeImageUrl(entry?.url),
              )
              .filter(Boolean)
        : [];

const photographyOriginalPath = (value?: string) => {
    try {
        const path = decodeURIComponent(new URL(value || '').pathname);
        return path.match(/^\/(?:photos\/originals|storage\/v1\/object\/(?:public\/)?photography)\/(.+)$/)?.[1];
    } catch {
        return undefined;
    }
};

type CloudflarePhotographyMedia = {
    cover?: { original?: string; small?: string; large?: string };
    images?: Array<{ original?: string; small?: string; large?: string }>;
};

const photographyMedia = photographyCloudflare as Record<string, CloudflarePhotographyMedia>;
const isCloudflarePhotographyUrl = (value: unknown): value is string => {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && url.hostname === 'assets.abodid.com';
    } catch {
        return false;
    }
};

const getCloudflarePhotographyMedia = (project: any) => {
    const generated = photographyMedia[String(project?.slug || '')];
    const storedCover = normalizeImageUrl(project?.cover_image) || normalizeImageUrl(project?.image);
    const storedImages = normalizeGalleryImages(project?.gallery_images || project?.images);
    const cfStoredImages = storedImages.filter(isCloudflarePhotographyUrl);
    const generatedCover = generated?.cover?.large
        || generated?.cover?.original
        || generated?.cover?.small
        || '';
    const generatedImages = (generated?.images || [])
        .map((image) => image.large || image.original || image.small || '')
        .filter(isCloudflarePhotographyUrl);

    const cover = isCloudflarePhotographyUrl(storedCover)
        ? storedCover
        : (generatedCover || storedCover || '');

    const images = cfStoredImages.length > 0
        ? cfStoredImages
        : (generatedImages.length > 0 ? generatedImages : storedImages);

    return {
        cover,
        images,
    };
};

// --- Research ---
export async function getResearchProjects({ featuredOnly = false }: { featuredOnly?: boolean } = {}): Promise<Project[]> {
    if (!isSupabaseConfigured() || !supabase) {
        return [];
    }

    let query = supabase
        .from('research')
        .select('*')
        .eq('published', true)
        .eq('visible', true);

    if (featuredOnly) {
        query = query.eq('featured', true);
    }

    const { data, error } = await query.order('sort_order', { ascending: true });

    if (error || !data) {
        console.error("Research projects could not be loaded from Supabase:", error);
        return [];
    }

    return data
        .map((p: any) => {
            const blocks = Array.isArray(p.blocks) ? p.blocks : [];
            const presented = researchPresentation(blocks);
            const fallbackOutcome = presented.outcomeStatus || presented.outcomeText || '';
            return {
                ...p,
                slug: p.slug,
                href: `/research/${p.slug}`,
                tags: Array.isArray(p.tags) ? p.tags : (p.tags ? p.tags.split(',') : []),
                image: p.cover_image,
                blocks,
                genre: p.genre || 'Research project',
                role: p.role || 'Research project',
                outcome: p.outcome || fallbackOutcome,
                accent: p.accent || 'lime'
            };
        })
        .filter(Boolean);
}

export async function getProjects(): Promise<Project[]> {
    return getResearchProjects();
}

export async function getProjectBySlug(slug: string): Promise<Project | null> {
    if (!isSupabaseConfigured() || !supabase) return null;

    const { data, error } = await supabase
        .from('research')
        .select('*')
        .eq('slug', slug)
        .single();

    if (error) {
        console.error(`Error fetching research ${slug}:`, error);
        return null;
    }
    const blocks = Array.isArray(data.blocks) ? data.blocks : [];
    const presented = researchPresentation(blocks);
    const fallbackOutcome = presented.outcomeStatus || presented.outcomeText || '';
    return {
        ...data,
        href: `/research/${data.slug}`,
        image: data.cover_image,
        tags: Array.isArray(data.tags) ? data.tags : [],
        blocks,
        genre: data.genre || 'Research project',
        role: data.role || 'Research project',
        outcome: data.outcome || fallbackOutcome,
        accent: data.accent || 'lime',
        published: Boolean(data.published),
        experiment_url: data.experiment_url || data.link || null,
        gallery_images: Array.isArray(data.gallery_images) ? data.gallery_images : []
    } as Project;
}

// --- Photography ---
// Important: mockPhotography from utils might allow implicit "any", we cast it for safety
export async function getFeaturedPhotography(): Promise<PhotographyProject[]> {
    if (!isSupabaseConfigured() || !supabase) return mockPhotography as unknown as PhotographyProject[];

    const { data, error } = await supabase
        .from('photography')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching photography:', error);
        return mockPhotography as unknown as PhotographyProject[];
    }

    return data.map((project: any) => {
        const media = getCloudflarePhotographyMedia(project);
        return {
            title: project.title,
            category: project.category,
            image: media.cover,
            href: `/photography/${project.slug}`,
            slug: project.slug,
            published: project.published
        } as PhotographyProject;
    });
}

export async function getAllPhotography(): Promise<PhotographyProject[]> {
    if (!isSupabaseConfigured() || !supabase) return mockPhotography as unknown as PhotographyProject[];

    const { data, error } = await supabase
        .from('photography')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
        if (error) console.error('Error fetching all photography:', error);
        return mockPhotography as unknown as PhotographyProject[];
    }

    return data.map((project: any) => {
        const media = getCloudflarePhotographyMedia(project);
        return {
            title: project.title,
            category: project.category,
            image: media.cover,
            tags: project.tags || [],
            images: media.images,
            href: `/photography/${project.slug}`,
            slug: project.slug,
            published: project.published
        } as PhotographyProject;
    });
}

export async function getPhotographyBySlug(slug: string): Promise<PhotographyProject | null> {
    if (!isSupabaseConfigured() || !supabase) return null;

    const { data: project, error: projectError } = await supabase
        .from('photography')
        .select('*')
        .eq('slug', slug)
        .eq('published', true)
        .single();

    if (projectError || !project) return null;

    const media = getCloudflarePhotographyMedia(project);
    const storedFrames = new Map<string, PhotographyFrame>();
    const framesByOriginalPath = new Map<string, PhotographyFrame>();
    for (const frame of Array.isArray(project.gallery_images) ? project.gallery_images : []) {
        if (!frame || typeof frame !== 'object' || !frame.url) continue;
        storedFrames.set(normalizeImageUrl(frame.url), frame);
        const path = photographyOriginalPath(frame.url);
        if (path) framesByOriginalPath.set(path, frame);
    }
    const aliases = new Map<string, PhotographyFrame>();
    for (const image of photographyMedia[slug]?.images || []) {
        const urls = [image.original, image.large, image.small].filter((url): url is string => Boolean(url));
        const originalPath = photographyOriginalPath(image.original);
        const frame = urls.map((url) => storedFrames.get(url)).find(Boolean)
            || (originalPath && framesByOriginalPath.get(originalPath));
        if (frame) urls.forEach((url) => aliases.set(url, frame));
    }

    return {
        ...project,
        cover_image: media.cover,
        gallery_images: media.images.map((url, index) => ({ ...(storedFrames.get(url) || aliases.get(url)), url, sort_order: index })),
        image: media.cover,
        images: media.images
    } as PhotographyProject;
}

// --- Blog ---
export async function getRecentPosts(limit = 3): Promise<BlogPost[]> {
    const fallback = () => [...mockPosts]
        .sort((first, second) => new Date(second.date).getTime() - new Date(first.date).getTime())
        .slice(0, limit) as unknown as BlogPost[];
    if (!isSupabaseConfigured() || !supabase) return fallback();

    const { data, error } = await supabase
        .from('blog')
        .select('*')
        .eq('published', true)
        .eq('archived', false)
        .lte('published_at', new Date().toISOString())
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('slug')
        .limit(limit);

    if (error) return fallback();

    return data.map((post: any) => ({
        title: post.title,
        date: new Date(post.published_at).toLocaleDateString(),
        tags: post.tags || [],
        image: post.cover_image,
        category: post.category || [],
        href: `/blog/${post.slug}`,
        slug: post.slug,
        published: post.published,
        description: post.excerpt || '',
        published_at: post.published_at,
        blocks: post.blocks,
        content: post.content
    } as BlogPost));
}

export async function getAllPosts(): Promise<BlogPost[]> {
    // Listing consumers only need summary fields. Keep article bodies on detail routes.
    const mappedMock = mockPosts.map((p: any) => ({
        title: p.title,
        slug: p.slug || String(p.href || '').replace(/^\/blog\//, ''),
        href: p.href,
        image: p.image,
        category: Array.isArray(p.category) ? p.category : [p.category].filter(Boolean),
        tags: p.tags || [],
        pubDate: new Date(p.date),
        date: p.date,
        description: p.description || p.title,
        published: true,
        published_at: new Date(p.date).toISOString(),
    }));

    if (!isSupabaseConfigured() || !supabase) return mappedMock as unknown as BlogPost[];

    const { data, error } = await supabase
        .from('blog')
        .select('title,slug,published_at,tags,cover_image,category,excerpt,published,sort_order')
        .eq('published', true)
        .eq('archived', false)
        .lte('published_at', new Date().toISOString())
        .order('sort_order', { ascending: true })
        .order('published_at', { ascending: false });

    if (error) return mappedMock as unknown as BlogPost[];

    return data.map((post: any) => ({
        title: post.title,
        date: new Date(post.published_at).toLocaleDateString(),
        pubDate: new Date(post.published_at),
        tags: post.tags || [],
        image: post.cover_image,
        category: post.category || [],
        href: `/blog/${post.slug}`,
        description: post.excerpt || '',
        slug: post.slug,
        published: post.published,
        published_at: post.published_at,
        sort_order: post.sort_order,
    } as BlogPost));
}

export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
    if (!isSupabaseConfigured() || !supabase) return null;

    const { data, error } = await supabase
        .from('blog')
        .select('*')
        .eq('slug', slug)
        .eq('published', true)
        .eq('archived', false)
        .lte('published_at', new Date().toISOString())
        .single();

    if (error) {
        console.error(`Error fetching blog post ${slug}:`, error);
        return null;
    }
    return data;
}

export async function getNextPost(currentSlug: string): Promise<BlogPost | null> {
    const posts = await getAllPosts();
    const index = posts.findIndex(p => p.href.endsWith(`/${currentSlug}`));

    if (index !== -1 && index < posts.length - 1) {
        return posts[index + 1];
    }
    return null;
}

export async function getRelatedPost(currentSlug: string, category: string | string[]): Promise<BlogPost | null> {
    const allPosts = await getAllPosts();
    const otherPosts = allPosts.filter(p => !p.href.endsWith(`/${currentSlug}`));

    if (otherPosts.length === 0) return null;

    const categoryMatches = otherPosts.filter(p => {
        if (!category || !p.category) return false;
        const currentCats = Array.isArray(category) ? category : [category];
        const postCats = Array.isArray(p.category) ? p.category : [p.category];
        return currentCats.some(c => postCats.includes(c));
    });

    if (categoryMatches.length > 0) {
        return categoryMatches[Math.floor(Math.random() * categoryMatches.length)];
    }

    return otherPosts[Math.floor(Math.random() * otherPosts.length)];
}

// --- Films ---
export const slugify = (text: string): string =>
    String(text || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

const normalizeFilmRecord = (film: any): Film => {
    const title = film.title || '';
    const slug = (film.slug && String(film.slug).trim()) || slugify(title);
    return {
        id: film.id,
        slug,
        title,
        description: film.description || '',
        year: film.year ? String(film.year) : '',
        image: film.thumbnail_url || film.image || '',
        videoUrl: film.video_url || film.videoUrl || '',
        roles: film.roles || [],
        categories: film.categories || [],
        shade: film.shade || film.color || null,
        published: Boolean(film.published),
        sort_order: film.sort_order,
        updated_at: film.updated_at || film.created_at,
        video_published_at: film.video_published_at || null,
    };
};

export async function getFilms(): Promise<Film[]> {
    if (!isSupabaseConfigured() || !supabase) return [];

    const { data, error } = await supabase
        .from('films')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true })
        .order('year', { ascending: false });

    if (error) return [];

    return data.map(normalizeFilmRecord);
}

export async function getFilmBySlug(slug: string): Promise<Film | null> {
    const cleanSlug = decodeURIComponent(slug || '').trim().toLowerCase();
    if (!cleanSlug) return null;

    if (!isSupabaseConfigured() || !supabase) return null;

    const { data, error } = await supabase
        .from('films')
        .select('*')
        .eq('published', true)
        .ilike('slug', cleanSlug)
        .maybeSingle();

    if (!error && data) {
        return normalizeFilmRecord(data);
    }

    // Fallback: search all published films in case slug column was null in database
    const allFilms = await getFilms();
    const match = allFilms.find(
        (f) => f.slug?.toLowerCase() === cleanSlug || slugify(f.title) === cleanSlug,
    );
    return match || null;
}

// --- Research Papers ---
const normalizeResearchPaperRecord = (paper: any): ResearchPaper => {
    const title = paper.title || '';
    const slug = (paper.slug && String(paper.slug).trim()) || slugify(title);
    return {
        id: paper.id,
        slug,
        title,
        formatted_title: paper.formatted_title,
        description: paper.description || paper.abstract || '',
        explanation: paper.explanation,
        tags: Array.isArray(paper.tags) ? paper.tags : [],
        pdf_url: paper.pdf_url || paper.source_url || '',
        published_at: paper.published_at || paper.created_at,
        published: paper.published !== false,
        updated_at: paper.updated_at || paper.created_at,
        authors: paper.authors,
        authors_json: paper.authors_json,
        journal: paper.journal || paper.publication,
        publication: paper.publication || paper.journal,
        year: paper.year || paper.published_year,
        published_year: paper.published_year || paper.year,
        abstract: paper.abstract || paper.description,
    };
};

export async function getResearchPapers(): Promise<ResearchPaper[]> {
    if (!isSupabaseConfigured() || !supabase) {
        // Never substitute invented papers for a curatorial collection.
        return [];
    }

    const { data, error } = await supabase
        .from('research_papers')
        .select('*')
        .eq('published', true)
        .order('published_at', { ascending: false });

    if (error) {
        console.error('Error fetching research papers:', error);
        return [];
    }

    return (data || []).map(normalizeResearchPaperRecord);
}

export async function getResearchPaperBySlug(slug: string): Promise<ResearchPaper | null> {
    const cleanSlug = decodeURIComponent(slug || '').trim().toLowerCase();
    if (!cleanSlug) return null;

    if (!isSupabaseConfigured() || !supabase) return null;

    const { data, error } = await supabase
        .from('research_papers')
        .select('*')
        .eq('published', true)
        .ilike('slug', cleanSlug)
        .maybeSingle();

    if (!error && data) {
        return normalizeResearchPaperRecord(data);
    }

    // Fallback: search all published papers
    const allPapers = await getResearchPapers();
    const match = allPapers.find(
        (p) => p.slug?.toLowerCase() === cleanSlug || slugify(p.title) === cleanSlug,
    );
    return match || null;
}

// --- Work Experience ---
export async function getWorkExperience(): Promise<WorkExperience[]> {
    if (!isSupabaseConfigured() || !supabase) {
        // Mock Data
        return [
            {
                role: 'Exhibition Experience Designer',
                company: 'Royal College of Art',
                duration: '2023 - 2025',
                description: 'Designed immersive physical and digital exhibition spaces for degree shows. Led the spatial planning and visitor journey for over 500 exhibits.',
                category: 'work',
                sort_order: 10,
                published: true
            },
            {
                role: 'Lead Photographer',
                company: 'Royal College of Art',
                duration: '2023 - 2025',
                description: 'Documented high-end and creative venues including the British Film Institute, Ollama, London, Frameless, RCA Graduate shows, International Body of Art, and Flat Time House.',
                category: 'work',
                sort_order: 20,
                published: true
            },
            {
                role: 'Creative Producer, Director, and Editor',
                company: 'Multiple Brands & MNCs',
                duration: '2017 - 2021',
                description: 'Produced content for select clients including Hermosa Art Design Studio, Wieden+Kennedy, Budweiser, Jawa Motorcycles, Pursuit of Portraits (New York), Uniqlo, and Odisha Tourism.',
                category: 'work',
                sort_order: 30,
                published: true
            },
            {
                role: 'Founder and Creative Director',
                company: 'Visual Notes Creative Agency (India)',
                duration: '2014 - 2017',
                description: 'Led a creative agency focused on UX design, promotional content, photography, brand films, and logo design. Shutdown operations in 2017 upon relocating to Mumbai.',
                category: 'work',
                sort_order: 40,
                published: true
            },
            {
                role: 'MA Information Experience Design',
                company: 'Royal College of Art',
                duration: '2023 – 2025',
                description: 'Exploring the intersection of data, design, and narrative. Focused on creating immersive installations and experimental interfaces that challenge traditional modes of information consumption.',
                category: 'education',
                sort_order: 10,
                published: true
            },
            {
                role: 'Master of Design',
                company: 'National Institute of Design',
                duration: '2019 - 2021',
                description: 'Specialized in New Media Design. Developed a strong foundation in interaction design, creative coding, and user experience, culminating in projects that bridge physical and digital realms.',
                category: 'education',
                sort_order: 20,
                published: true
            },
            {
                role: 'Bachelor of Arts',
                company: 'University of Creative Arts',
                duration: '2015 - 2018',
                description: 'Major in Film Making. Gained comprehensive experience in visual storytelling, cinematography, and post-production, laying the groundwork for a multidisciplinary creative practice.',
                category: 'education',
                sort_order: 30,
                published: true
            },
            {
                role: 'Apple Scholarship',
                company: 'Royal College of Art',
                duration: '2022',
                description: 'Awarded a full scholarship covering the entire tuition fees of £20,000 for the MA program at the Royal College of Art.',
                category: 'award',
                sort_order: 10,
                published: true
            },
            {
                role: 'BSA Conference 2026',
                company: 'University of Manchester',
                duration: '2026',
                description: 'Selected to present two papers at the British Sociological Association conference.',
                category: 'conference',
                sort_order: 20,
                published: true
            },
            {
                role: 'Cambridge Data School',
                company: 'Cambridge University',
                duration: '2026',
                description: 'Participant in the Cambridge Data School program.',
                category: 'conference',
                sort_order: 30,
                published: true
            }
        ] as WorkExperience[];
    }

    const { data, error } = await supabase
        .from('work_experience')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true });

    if (error) {
        console.error('Error fetching work experience:', error);
        return [];
    }

    return data as WorkExperience[];
}

// --- Services ---
export async function getServices(): Promise<ServiceItem[]> {
    if (!isSupabaseConfigured() || !supabase) {
        return [
            {
                category: 'offer',
                title: 'What I have to offer',
                content: 'Comprehensive creative services bridging design, technology, and storytelling.',
                items: [
                    "Commissioned visual storytelling for brands, editorials, and projects.",
                    "Visual narratives for publications and digital media.",
                    "Brand identity and campaign photography.",
                    "Intimate and honest captures of the human depth (Portrait).",
                    "Immersive physical and digital exhibition spaces.",
                    "UX Design and Prototyping for novel interactions."
                ],
                sort_order: 10,
                published: true
            },
            {
                category: 'skills',
                title: 'Creative & Research',
                items: [
                    "Photography (portrait, documentary, product, events)",
                    "Visual analysis",
                    "Image annotation & descriptive writing",
                    "Lighting",
                    "Video Editing",
                    "Metacognitive Communication",
                    "Teaching"
                ],
                sort_order: 20,
                published: true
            },
            {
                category: 'tools',
                title: 'Technical Toolkit',
                items: [
                    "Lightroom",
                    "Photoshop",
                    "Illustrator",
                    "Premiere Pro",
                    "DaVinci Resolve",
                    "DSLR & mirrorless systems",
                    "Colour grading",
                    "Retouching",
                    "HTML/CSS (working)",
                    "Generative AI workflows (Midjourney, Veo)"
                ],
                sort_order: 30,
                published: true
            }
        ] as ServiceItem[];
    }

    const { data, error } = await supabase
        .from('services')
        .select('*')
        .eq('published', true)
        .order('sort_order', { ascending: true });

    if (error) {
        console.error('Error fetching services:', error);
        return [];
    }

    return data as ServiceItem[];
}

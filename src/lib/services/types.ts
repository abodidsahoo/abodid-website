
export interface BaseEntity {
    id?: string;
    created_at?: string;
}

export interface Project extends BaseEntity {
    title: string;
    description: string;
    slug: string;
    href: string;
    image: string; // cover_image from DB
    video?: string;
    tags: string[];
    published: boolean;
    visible?: boolean;
    sort_order?: number;
    link?: string;
    repo_link?: string;
    experiment_url?: string;
    content?: string;
    blocks?: any[];
    genre?: string;
    role?: string;
    outcome?: string;
    accent?: 'lime' | 'pink' | 'yellow' | 'cyan' | 'orange' | 'purple';
    cover_image?: string;
    editor_settings?: Record<string, any>;
    gallery_images?: { id?: string; url: string; caption?: string; sort_order?: number }[];
}

export interface PhotographyFrame {
    url: string;
    alt?: string;
    caption?: string;
    credit?: string;
    originalFilename?: string;
    imageTitle?: string;
    imageMedium?: string;
    captureYear?: string;
    sort_order?: number;
}

export interface PhotographyProject extends BaseEntity {
    title: string;
    slug: string;
    href: string;
    category: string[];
    image: string; // cover_image
    published: boolean;
    sort_order?: number;
    tags?: string[];
    images?: string[]; // gallery_images URLs
    gallery_images?: PhotographyFrame[] | string[];
}

export interface BlogPost extends BaseEntity {
    title: string;
    slug: string;
    href: string;
    date: string; // formatted date
    pubDate: Date; // Date object
    description: string; // excerpt
    tags: string[];
    image: string; // cover_image
    category: string[];
    published: boolean;
    published_at: string;
    sort_order?: number;
    blocks?: any[];
    content?: string;
}

export interface MediaMention extends BaseEntity {
    title: string;
    publication: string;
    url: string;
    date: string; // formatted
    published_at?: string;
    categories: string[];
    image: string; // image_url
    image_alt?: string;
    sort_order?: number;
    published: boolean;
}

export interface Award extends BaseEntity {
    title: string;
    organization: string;
    year: string;
    category?: string;
    value?: string;
    date?: string;
    url?: string;
    description: string;
    published: boolean;
}

export interface Education extends BaseEntity {
    institution: string;
    location: string;
    degree: string;
    course: string;
    start_year: string;
    end_year: string;
    details: string;
    specialization?: string | null;
    link_text?: string | null;
    link_url?: string | null;
    sort_order?: number;
    year?: string; // For mock data/backward compatibility
    description?: string; // For mock data
    published?: boolean;
}

export interface Film extends BaseEntity {
    id?: string;
    slug?: string;
    title: string;
    description: string;
    year: string;
    image: string; // thumbnail_url
    videoUrl: string; // video_url
    roles: string[];
    categories: string[];
    shade?: string | null;
    published: boolean;
    sort_order?: number;
    updated_at?: string;
    video_published_at?: string | null;
}

export interface TimelineCard extends BaseEntity {
    id: string; // Ensure id is required if used as string
    year: string;
    title: string;
    description: string;
    sort_index?: number;
    image?: string; // thumbnail_url or image_url
    published?: boolean;
}

export interface CV extends BaseEntity {
    title: string;
    url: string;
}

export interface CVsResponse {
    artistCV: CV | null;
    professionalCVs: CV[];
}

export interface ResearchPaper extends BaseEntity {
    id?: string;
    slug?: string;
    title: string;
    formatted_title?: string;
    description: string;
    explanation?: string;
    tags: string[];
    pdf_url: string;
    published_at: string;
    published?: boolean;
    updated_at?: string;
    authors?: string;
    authors_json?: Array<string | { name?: string }>;
    journal?: string;
    publication?: string;
    year?: number | string;
    published_year?: number | string;
    abstract?: string;
}

export interface PageMetadata extends BaseEntity {
    page_path: string;
    page_title: string;
    meta_title?: string | null;
    meta_description?: string | null;
    og_image_url?: string | null;
    og_image_alt?: string | null;
    og_type?: string | null;
    focus_keyword?: string | null;
    robots_index?: boolean;
    title?: string;
    description?: string;
    image?: string;
    is_active: boolean;
}

export interface WorkExperience extends BaseEntity {
    role: string;
    company: string;
    duration: string;
    description: string;
    category: string;
    sort_order: number;
    published: boolean;
}

export interface ServiceItem extends BaseEntity {
    category: 'offer' | 'skills' | 'tools';
    title?: string;
    content?: string;
    items: string[]; // JSON array of strings
    sort_order: number;
    published: boolean;
}

export const prerender = false;
import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { invalidateLibraryIndex, readAllLibraryFiles, readLibrarySearchIndex } from '../../../../lib/media/libraryIndex';
import { readLibraryFolder, readLibraryFolderNames } from '../../../../lib/media/libraryFolders';
import { readLibraryPickerFolder } from '../../../../lib/media/libraryPicker';
import { readLibraryFolderTree, readLibraryTrash } from '../../../../lib/media/libraryTree';

export const GET: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;
    try {
        const params = new URL(request.url).searchParams;
        const view = params.get('view');
        if (params.get('refresh') === '1' && view !== 'all') invalidateLibraryIndex();
        if (view === 'tree') return jsonResponse(await readLibraryFolderTree(authorization.supabase, params.get('refresh') === '1'));
        if (view === 'search-index') return jsonResponse(await readLibrarySearchIndex(authorization.supabase, params.get('refresh') === '1'));
        if (view === 'trash') return jsonResponse(await readLibraryTrash(authorization.supabase));
        if (params.get('foldersOnly') === '1') return jsonResponse(await readLibraryFolderNames(authorization.supabase, params.get('folder') || ''));
        if (view === 'all') return jsonResponse(await readAllLibraryFiles(authorization.supabase, params));
        if (view === 'picker') return jsonResponse(await readLibraryPickerFolder(authorization.supabase, params.get('folder') || ''));
        return jsonResponse(await readLibraryFolder(authorization.supabase, params.get('folder') || ''));
    } catch (error) {
        console.error('Could not browse the media library:', error);
        return jsonResponse({ error: 'Could not open this folder. Refresh the library or check that the media folder migrations have been applied.' }, 500);
    }
};

import { NextRequest, NextResponse } from 'next/server';
import type { AuthedRouteContext } from '@/lib/api/with-auth';
import { withAuth } from '@/lib/api/with-auth';
import { validateBrandingFile } from '@/lib/customization/validate-branding-file';

/**
 * POST /api/branding/upload
 * Accepts a multipart/form-data upload with a single "file" field.
 * Validates type, extension, size, and content safety before accepting.
 *
 * On success returns { url } — the public Supabase Storage URL.

 */
export const POST = withAuth(async (req: NextRequest, ctx: AuthedRouteContext) => {
    let formData: FormData;
    try {
        formData = await req.formData();
    } catch {
        return NextResponse.json({ error: 'Expected multipart/form-data' }, { status: 400 });
    }

    const file = formData.get('file') as File | null;
    if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Missing "file" field' }, { status: 400 });
    }

    const buffer = new Uint8Array(await file.arrayBuffer());
    const result = validateBrandingFile(file.name, file.type, file.size, buffer);

    if (!result.valid) {
        return NextResponse.json({ error: result.error, code: result.code }, { status: 422 });
    }

    // Upload to Supabase Storage
    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const key = `${ctx.user.id}/${timestamp}-${safeName}`;

    const { error: uploadError } = await ctx.supabase.storage
      .from('branding-logos')
      .upload(key, buffer, {
        upsert: true,
        contentType: file.type,
        cacheControl: 'public, max-age=31536000',
      });

    if (uploadError) {
      console.error('Storage upload failed:', uploadError);
      return NextResponse.json({ error: 'Upload failed. Please try again.' }, { status: 500 });
    }

    const { data: { publicUrl } } = ctx.supabase.storage
      .from('branding-logos')
      .getPublicUrl(key);

    return NextResponse.json({ url: publicUrl }, { status: 200 });

});

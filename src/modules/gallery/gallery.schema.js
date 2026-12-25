const { z } = require('zod');
const s = require('../../common/schemas');

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const SIGNATURES = [
    { type: 'image/jpeg', matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { type: 'image/png', matches: (b) => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
    { type: 'image/webp', matches: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' },
];

/** Data URL -> { type, bytes }. The type is read from the bytes, not from what the client claims. */
const image = z.string({ error: 'An image is required.' }).transform((value, ctx) => {
    const fail = (message) => {
        ctx.addIssue({ code: 'custom', message });
        return z.NEVER;
    };
    const match = /^data:image\/[a-z+]+;base64,([A-Za-z0-9+/]+=*)$/.exec(value);
    if (!match) return fail('The image must be a JPEG, PNG or WebP file.');
    const bytes = Buffer.from(match[1], 'base64');
    if (bytes.length > MAX_IMAGE_BYTES) return fail('The image must be smaller than 2 MB.');
    const signature = SIGNATURES.find((x) => x.matches(bytes));
    return signature ? { type: signature.type, bytes } : fail('The image must be a JPEG, PNG or WebP file.');
});

const create = z.object({
    title: s.requiredText('Title', 150),
    category: s.requiredText('Category', 60),
    description: s.clearableText('Description', 1000),
    people_reached: z.preprocess((v) => (v === '' || v == null ? 0 : v), z.coerce.number({ error: 'People reached must be a number.' }).int().min(0).max(10_000_000)),
    image,
});

module.exports = { create, list: z.object(s.pageQuery(12, 60)), idParams: s.idParams('gallery post ID') };

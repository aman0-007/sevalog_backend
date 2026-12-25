const POST = `post_id, title, category, description, people_reached, created_at, '/public/gallery/' || post_id || '/image' AS image_path`;

const list = async (db, { limit, offset }) =>
    (
        await db.query(`SELECT ${POST}, COUNT(*) OVER()::integer AS full_count FROM gallery_posts ORDER BY created_at DESC, post_id LIMIT $1 OFFSET $2`, [limit, offset])
    ).rows;

const insert = async (db, { title, category, description, people_reached, image }, adminId) =>
    (
        await db.query(
            `INSERT INTO gallery_posts (title, category, description, people_reached, image_type, image_data, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${POST}`,
            [title, category, description ?? null, people_reached, image.type, image.bytes, adminId]
        )
    ).rows[0];

const findImage = async (db, id) => (await db.query('SELECT image_type, image_data FROM gallery_posts WHERE post_id = $1', [id])).rows[0];
const remove = async (db, id) => (await db.query('DELETE FROM gallery_posts WHERE post_id = $1', [id])).rowCount > 0;

module.exports = { list, insert, findImage, remove };

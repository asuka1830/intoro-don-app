module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const term = (req.query.term || '').trim();
  if (!term) {
    return res.status(400).json({ error: '検索キーワード（term）を指定してください。' });
  }

  const rawLimit = parseInt(req.query.limit, 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 10), 200) : 120;

  const url =
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}` +
    `&country=JP&media=music&entity=song&lang=ja_jp&limit=${limit}`;

  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'IntroDonApp/1.0' }
    });

    if (!response.ok) {
      return res.status(response.status).json({ error: 'iTunes APIの取得に失敗しました。' });
    }

    const data = await response.json();
    // 5分間エッジキャッシュして飲み会中の連続検索を高速化
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: '検索サーバーでエラーが発生しました。', detail: err.message });
  }
};

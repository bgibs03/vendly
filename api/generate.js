// Vercel serverless function — keeps your API key safe on the server
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { description, condition, platform, images } = req.body;

    if (!description && (!images || images.length === 0)) {
      return res.status(400).json({ error: 'Need a description or at least one photo' });
    }

    const prompt = `You are an expert reseller assistant who knows current resale market prices across eBay, Etsy, Poshmark, Mercari, and Facebook Marketplace.

Based on the item, condition, and any photos provided, return:
1. A fair market price estimate (single dollar amount)
2. A realistic price range (low and high)
3. A compelling, SEO-optimized listing title (max 80 characters) for ${platform || 'eBay'}
4. A full listing description (3-4 sentences, honest and enticing — mention condition and any flaws clearly)
5. 6 relevant search tags/keywords buyers actually search for

Item: ${description || '(see photos)'}
Condition: ${condition || 'good'}
Platform: ${platform || 'eBay'}

Respond ONLY with valid JSON, no markdown, no extra text:
{"price":"$XX","price_low":"$XX","price_high":"$XX","title":"...","description":"...","tags":["t1","t2","t3","t4","t5","t6"]}`;

    const content = [];
    if (images && images.length > 0) {
      images.forEach(img => {
        content.push({
          type: 'image',
          source: { type: 'base64', media_type: img.media_type, data: img.data }
        });
      });
    }
    content.push({ type: 'text', text: prompt });

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content }]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('Anthropic API error:', errText);
      return res.status(500).json({ error: 'AI service error. Please try again.' });
    }

    const data = await response.json();
    const text = data.content.map(b => b.text || '').join('');
    const cleaned = text.replace(/```json|```/g, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.error('JSON parse error:', cleaned);
      return res.status(500).json({ error: 'Could not process the response. Try again.' });
    }

    return res.status(200).json(parsed);
  } catch (err) {
    console.error('Server error:', err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}

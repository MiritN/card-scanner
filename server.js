const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');

// טעינת .env אם קיים (לפיתוח מקומי)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const eqIndex = line.indexOf('=');
    if (eqIndex > 0) {
      const key = line.substring(0, eqIndex).trim();
      const val = line.substring(eqIndex + 1).trim();
      if (key && !process.env[key]) process.env[key] = val;
    }
  });
}

const app = express();
const PORT = process.env.PORT || 3000;

// יצירת תיקיית uploads
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const upload = multer({ dest: uploadsDir });

// טעינת מסד נתונים
let cardsDB = { cards: [] };
try {
  cardsDB = JSON.parse(fs.readFileSync(path.join(__dirname, 'cards-db.json'), 'utf8'));
} catch (e) { }

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// health check
app.get('/health', (req, res) => res.send('OK'));

// סריקת קלף
app.post('/scan', upload.single('card'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'לא הועלתה תמונה' });

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return res.status(500).json({ success: false, error: 'מפתח API חסר' });

    const client = new Anthropic({ apiKey });
    const imageData = fs.readFileSync(req.file.path);
    const base64Image = imageData.toString('base64');
    const mimeType = req.file.mimetype || 'image/jpeg';

    try { fs.unlinkSync(req.file.path); } catch (e) { }

    const response = await client.messages.create({
      model: 'claude-opus-4-5',
      max_tokens: 1024,
      system: `אתה מומחה לקלפי כדורגל. זהה את הקלף בתמונה והחזר JSON בלבד:
{
  "player": "שם השחקן באנגלית",
  "team": "שם הקבוצה",
  "season": "עונה",
  "series": "שם הסדרה",
  "type": "סוג הקלף",
  "cardNumber": "מספר או null"
}`,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mimeType, data: base64Image } },
          { type: 'text', text: 'זהה את הקלף הזה.' }
        ]
      }]
    });

    const text = response.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('לא ניתן לזהות את הקלף');

    const cardInfo = JSON.parse(jsonMatch[0]);
    const priceInfo = findCardPrice(cardInfo);

    res.json({ success: true, card: cardInfo, price: priceInfo });

  } catch (error) {
    console.error('שגיאה:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

function findCardPrice(cardInfo) {
  const player = (cardInfo.player || '').toLowerCase();
  const type = (cardInfo.type || '').toLowerCase();
  const series = (cardInfo.series || '').toLowerCase();

  for (const card of cardsDB.cards) {
    if (player.includes(card.player.toLowerCase()) || card.player.toLowerCase().includes(player)) {
      if (type.includes(card.type.toLowerCase()) || series.includes(card.series.toLowerCase())) {
        return card.price;
      }
    }
  }

  if (type.includes('man of the match') && type.includes('signature')) return { min: 15, max: 60, currency: '₪', rarity: 'נדיר' };
  if (type.includes('man of the match')) return { min: 8, max: 30, currency: '₪', rarity: 'נדיר' };
  if (type.includes('limited') || type.includes('gold')) return { min: 20, max: 100, currency: '₪', rarity: 'מאוד נדיר' };
  return { min: 2, max: 8, currency: '₪', rarity: 'נפוץ' };
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 שרת רץ על פורט ${PORT}`);
});

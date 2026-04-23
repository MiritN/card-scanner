const express = require('express');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');

// טעינת .env אם קיים (לפיתוח מקומי)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex > 0) {
        const key = trimmed.substring(0, eqIndex).trim();
        const val = trimmed.substring(eqIndex + 1).trim();
        if (!process.env[key]) process.env[key] = val;
      }
    }
  });
}

const app = express();

// יצירת תיקיית uploads אם לא קיימת
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

const upload = multer({ dest: uploadsDir });

// טעינת מסד הנתונים
let cardsDB = { cards: [] };
try {
  cardsDB = JSON.parse(fs.readFileSync(path.join(__dirname, 'cards-db.json'), 'utf8'));
} catch (e) {
  console.log('cards-db.json לא נמצא, ממשיך בלי מסד נתונים');
}

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// health check לRailway
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.post('/scan', upload.single('card'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'לא הועלתה תמונה' });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ success: false, error: 'מפתח API חסר' });
    }

    const client = new Anthropic({ apiKey });

    const imagePath = req.file.path;
    const imageData = fs.readFileSync(imagePath);
    const base64Image = imageData.toString('base64');
    const mimeType = req.file.mimetype || 'image/jpeg';

    const response = await client.messages.create({
      model: 'claude-opus-4-5',
      max_tokens: 1024,
      system: `אתה מומחה לקלפי כדורגל. כשמקבלים תמונה של קלף, תזהה:
1. שם השחקן (באנגלית)
2. שם הקבוצה
3. שנת העונה (לדוגמה: 2022-23)
4. סדרת הקלף (Topps Match Attax, Panini FIFA, וכו')
5. סוג הקלף (רגיל, Man of the Match, Limited Edition וכו')
6. מספר הקלף אם מופיע

החזר תשובה בפורמט JSON בלבד, כך:
{
  "player": "שם השחקן",
  "team": "שם הקבוצה",
  "season": "עונה",
  "series": "שם הסדרה",
  "type": "סוג הקלף",
  "cardNumber": "מספר הקלף או null"
}`,
      messages: [{
        role: 'user',
        content: [{
          type: 'image',
          source: {
            type: 'base64',
            media_type: mimeType,
            data: base64Image
          }
        }, {
          type: 'text',
          text: 'זהה את הקלף הזה ותחזיר JSON בלבד.'
        }]
      }]
    });

    // ניקוי קובץ זמני
    try { fs.unlinkSync(imagePath); } catch (e) {}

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

  if (type.includes('man of the match') && type.includes('signature')) {
    return { min: 15, max: 60, currency: '₪', rarity: 'נדיר' };
  } else if (type.includes('man of the match')) {
    return { min: 8, max: 30, currency: '₪', rarity: 'נדיר' };
  } else if (type.includes('limited') || type.includes('gold')) {
    return { min: 20, max: 100, currency: '₪', rarity: 'מאוד נדיר' };
  } else {
    return { min: 2, max: 8, currency: '₪', rarity: 'נפוץ' };
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 האפליקציה של תומר רצה על פורט ${PORT}`);
});

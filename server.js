// טעינת משתני סביבה מהקובץ .env
const fs = require('fs');
const envPath = require('path').join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const [key, ...val] = line.split('=');
    if (key && val.length) process.env[key.trim()] = val.join('=').trim();
  });
}
const express = require('express');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const upload = multer({ dest: 'uploads/' });
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

app.use(express.static('public'));
app.use(express.json());

// טעינת מסד נתוני הקלפים
const cardsDB = JSON.parse(fs.readFileSync('./cards-db.json', 'utf8'));

app.post('/scan', upload.single('card'), async (req, res) => {
  try {
    const imagePath = req.file.path;
    const imageData = fs.readFileSync(imagePath);
    const base64Image = imageData.toString('base64');
    const mimeType = req.file.mimetype;

    // שליחה ל-Claude לזיהוי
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

    // ניקוי הקובץ הזמני
    fs.unlinkSync(imagePath);

    // פירוש התשובה
    const text = response.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('לא ניתן לזהות את הקלף');

    const cardInfo = JSON.parse(jsonMatch[0]);

    // חיפוש ערך במסד הנתונים
    const priceInfo = findCardPrice(cardInfo);

    res.json({
      success: true,
      card: cardInfo,
      price: priceInfo
    });

  } catch (error) {
    console.error('שגיאה:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

function findCardPrice(cardInfo) {
  // חיפוש לפי שחקן וסוג
  const player = cardInfo.player?.toLowerCase() || '';
  const type = cardInfo.type?.toLowerCase() || '';
  const series = cardInfo.series?.toLowerCase() || '';

  for (const card of cardsDB.cards) {
    if (player.includes(card.player.toLowerCase()) ||
        card.player.toLowerCase().includes(player)) {
      if (type.includes(card.type.toLowerCase()) ||
          series.includes(card.series.toLowerCase())) {
        return card.price;
      }
    }
  }

  // תמחור לפי סוג קלף אם לא נמצא במסד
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

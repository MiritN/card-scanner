const fs = require('fs');
const envPath = require('path').join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const [key, ...val] = line.split('=');
    if (key && val.length) process.env[key.trim()] = val.join('=').trim();
  });
}
const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

async function test() {
  try {
    console.log('מפתח API:', process.env.ANTHROPIC_API_KEY ? 'נמצא ✅' : 'חסר ❌');
    console.log('בודק חיבור ל-Claude...');

    const response = await client.messages.create({
      model: 'claude-opus-4-5',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'אמור "שלום תומר" בלבד' }]
    });

    console.log('תשובה:', response.content[0].text);
    console.log('הכל עובד! ✅');
  } catch (err) {
    console.log('שגיאה:', err.message);
  }
}

test();

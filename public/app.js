const uploadZone = document.getElementById('uploadZone');
const fileInput = document.getElementById('fileInput');
const previewContainer = document.getElementById('previewContainer');
const preview = document.getElementById('preview');
const scanBtn = document.getElementById('scanBtn');
const loading = document.getElementById('loading');
const resultCard = document.getElementById('resultCard');
const errorCard = document.getElementById('errorCard');

let selectedFile = null;

// בחירת קובץ
fileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  selectedFile = file;
  const url = URL.createObjectURL(file);
  preview.src = url;

  uploadZone.style.display = 'none';
  previewContainer.style.display = 'block';
  resultCard.style.display = 'none';
  errorCard.style.display = 'none';
});

// סריקת קלף
scanBtn.addEventListener('click', async () => {
  if (!selectedFile) return;

  previewContainer.style.display = 'none';
  loading.style.display = 'block';
  resultCard.style.display = 'none';
  errorCard.style.display = 'none';

  try {
    const formData = new FormData();
    formData.append('card', selectedFile);

    const response = await fetch('/scan', {
      method: 'POST',
      body: formData
    });

    const data = await response.json();

    loading.style.display = 'none';

    if (data.success) {
      showResult(data.card, data.price);
    } else {
      errorCard.style.display = 'block';
    }
  } catch (err) {
    loading.style.display = 'none';
    errorCard.style.display = 'block';
  }
});

function showResult(card, price) {
  document.getElementById('playerName').textContent = card.player || 'לא זוהה';
  document.getElementById('teamName').textContent = card.team || '';
  document.getElementById('season').textContent = card.season || '-';
  document.getElementById('series').textContent = card.series || '-';
  document.getElementById('cardType').textContent = card.type || '-';
  document.getElementById('rarityBadge').textContent = price.rarity || 'נפוץ';
  document.getElementById('priceMin').textContent = price.min || '?';
  document.getElementById('priceMax').textContent = price.max || '?';
  document.getElementById('priceCurrency').textContent = price.currency || '₪';

  resultCard.style.display = 'block';
}

// איפוס
function resetApp() {
  selectedFile = null;
  fileInput.value = '';
  preview.src = '';
  uploadZone.style.display = 'block';
  previewContainer.style.display = 'none';
  resultCard.style.display = 'none';
  errorCard.style.display = 'none';
  loading.style.display = 'none';
}

document.getElementById('resetBtn').addEventListener('click', resetApp);
document.getElementById('resetBtn2').addEventListener('click', resetApp);
document.getElementById('resetBtn3').addEventListener('click', resetApp);

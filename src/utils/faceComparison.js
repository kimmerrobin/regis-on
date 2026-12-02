// RegisON Biometric Facial Engine (128-D Deep Learning Embeddings via @vladmandic/face-api)
// Utiliza redes neurais locais (TinyFaceDetector + FaceLandmark68Tiny + ResNet-34 FaceRecognitionNet)
// Roda 100% no navegador com suporte offline após o primeiro carregamento dos pesos (/models).

import * as faceapi from '@vladmandic/face-api';

const MODEL_URL = '/models';
const MATCH_DISTANCE_THRESHOLD = 0.50;
const MAX_CACHE_ENTRIES = 200;

let modelsPromise = null;
let modelsReady = false;
const descriptorCache = new Map();

function getCacheKey(imageSource) {
  if (!imageSource || typeof imageSource !== 'string') return '';
  return `${imageSource.length}:${imageSource.slice(0, 48)}:${imageSource.slice(-48)}`;
}

function setCachedDescriptor(key, descriptor) {
  if (!key || !descriptor) return;
  if (descriptorCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = descriptorCache.keys().next().value;
    if (firstKey) descriptorCache.delete(firstKey);
  }
  descriptorCache.set(key, descriptor);
}

/**
 * Carrega os modelos neurais de detecção, pontos faciais (68 landmarks) e reconhecimento (128D)
 */
export async function loadFaceModels() {
  if (modelsReady) return true;
  if (modelsPromise) return modelsPromise;

  modelsPromise = Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ])
    .then(() => {
      modelsReady = true;
      return true;
    })
    .catch((err) => {
      modelsPromise = null;
      modelsReady = false;
      throw err;
    });

  return modelsPromise;
}

export function areModelsLoaded() {
  return modelsReady;
}

function loadImageElement(imageSource) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = imageSource;
  });
}

/**
 * Extrai o vetor biométrico neural de 128 dimensões de uma imagem facial
 */
export async function extractFaceDescriptor(imageSource) {
  if (!imageSource) return null;

  const key = getCacheKey(imageSource);
  if (key && descriptorCache.has(key)) {
    return descriptorCache.get(key);
  }

  await loadFaceModels();
  const img = await loadImageElement(imageSource);
  if (!img) return null;

  let detection = await faceapi
    .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 }))
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!detection) {
    detection = await faceapi
      .detectSingleFace(img, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 }))
      .withFaceLandmarks(true)
      .withFaceDescriptor();
  }

  if (!detection || !detection.descriptor) {
    return null;
  }

  setCachedDescriptor(key, detection.descriptor);
  return detection.descriptor;
}

/**
 * Pré-calcula e guarda em cache os descritores 128-D dos colaboradores cadastrados
 */
export async function warmupEmployeeDescriptors(employeesList) {
  if (!employeesList || employeesList.length === 0) return;
  try {
    await loadFaceModels();
    for (const emp of employeesList) {
      if (!emp?.photo) continue;
      const key = getCacheKey(emp.photo);
      if (key && descriptorCache.has(key)) continue;
      try {
        await extractFaceDescriptor(emp.photo);
      } catch {
        // Ignora imagem individual inválida sem interromper os demais
      }
    }
  } catch (err) {
    console.error('Erro no pré-carregamento biométrico:', err);
  }
}

/**
 * Converte distância euclidiana (0..1+) em percentual intuitivo calibrado para MATCH_DISTANCE_THRESHOLD = 0.50
 */
function distanceToConfidence(distance) {
  if (typeof distance !== 'number' || Number.isNaN(distance)) return 0;

  if (distance <= MATCH_DISTANCE_THRESHOLD) {
    const score = 99.4 - (distance / MATCH_DISTANCE_THRESHOLD) * 24.4;
    return Math.min(99.4, Math.max(75.0, Math.round(score * 10) / 10));
  }

  const nonMatchScore = (1 - distance) * 100;
  return Math.max(5.0, Math.min(64.9, Math.round(nonMatchScore * 10) / 10));
}

/**
 * Valida se há realmente um rosto humano nítido na moldura (usando detector neural + 68 landmarks)
 */
export async function validateFaceStructure(imageSource) {
  try {
    const descriptor = await extractFaceDescriptor(imageSource);
    if (!descriptor) {
      return {
        valid: false,
        reason:
          'Nenhum rosto humano nítido foi detectado na moldura. Centralize o rosto inteiro (olhos, nariz e boca visíveis) em um local iluminado.',
      };
    }
    return { valid: true, descriptor };
  } catch (err) {
    console.error('Erro na validação neural da face:', err);
    return {
      valid: false,
      reason: 'Não foi possível carregar a IA de reconhecimento facial. Recarregue a página e tente novamente.',
    };
  }
}

/**
 * Compara duas fotos faciais usando distância euclidiana entre embeddings neurais 128-D
 */
export async function compareFaces(photoA, photoB) {
  try {
    if (!photoA || !photoB) return 0;
    const [descA, descB] = await Promise.all([
      extractFaceDescriptor(photoA),
      extractFaceDescriptor(photoB),
    ]);
    if (!descA || !descB) return 0;

    const dist = faceapi.euclideanDistance(descA, descB);
    return distanceToConfidence(dist);
  } catch (err) {
    console.error('Erro na comparação facial RegisON:', err);
    return 0;
  }
}

/**
 * Busca no banco de colaboradores a melhor correspondência facial com limiar estrito anti-colisão
 */
export async function findBestMatch(livePhoto, employeesList, minThreshold = 75) {
  if (!employeesList || employeesList.length === 0) {
    return { match: null, confidence: '0%', status: 'EMPTY_DATABASE' };
  }

  let liveDescriptor = null;
  try {
    liveDescriptor = await extractFaceDescriptor(livePhoto);
  } catch (err) {
    console.error('Erro ao analisar rosto ao vivo:', err);
    return {
      match: null,
      confidence: '0%',
      status: 'NO_FACE',
      message: 'Não foi possível carregar os modelos da IA facial. Verifique a conexão inicial.',
    };
  }

  if (!liveDescriptor) {
    return {
      match: null,
      confidence: '0%',
      status: 'NO_FACE',
      message: 'Nenhum rosto humano nítido foi detectado na moldura. Olhe de frente para a câmera.',
    };
  }

  let bestMatch = null;
  let minDist = Infinity;

  for (const emp of employeesList) {
    if (!emp?.photo) continue;
    try {
      const empDescriptor = await extractFaceDescriptor(emp.photo);
      if (!empDescriptor) continue;
      const dist = faceapi.euclideanDistance(liveDescriptor, empDescriptor);
      if (dist < minDist) {
        minDist = dist;
        bestMatch = emp;
      }
    } catch {
      // Pula registro com foto incompatível
    }
  }

  if (!bestMatch || !Number.isFinite(minDist)) {
    return {
      match: null,
      confidence: '0%',
      status: 'NOT_RECOGNIZED',
    };
  }

  const bestScore = distanceToConfidence(minDist);
  const confidenceFormatted = `${bestScore.toFixed(1)}%`;

  if (minDist <= MATCH_DISTANCE_THRESHOLD && bestScore >= minThreshold) {
    return {
      match: bestMatch,
      confidence: confidenceFormatted,
      status: 'RECOGNIZED',
    };
  }

  return {
    match: null,
    confidence: confidenceFormatted,
    status: 'NOT_RECOGNIZED',
  };
}

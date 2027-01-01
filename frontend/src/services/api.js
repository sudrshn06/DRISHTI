import axios from 'axios';
import { approvedDestination, tokenSession, clearSessionState } from './sessionState';

const baseURL =
  import.meta.env.VITE_API_BASE_URL ||
  `${window.location.protocol}//${window.location.hostname}:8000/api`;

const api = axios.create({
  baseURL,
});

const tokenKey = 'drishti_token';
let accessToken = null;
try {
  // Never import a machine-wide legacy session into a new tab.
  localStorage.removeItem(tokenKey);
  accessToken = sessionStorage.getItem(tokenKey);
} catch {
  // Storage-restricted browsers can still use the in-memory session.
}

function storeToken(token) {
  accessToken = token;
  try {
    if (token) sessionStorage.setItem(tokenKey, token);
    else sessionStorage.removeItem(tokenKey);
  } catch {
    // In-memory only.
  }
}

export const currentToken = () => accessToken;
export const endSession = (expected) => {
  if (!expected || accessToken !== expected) return;
  storeToken(null);
  clearSessionState();
  window.dispatchEvent(new Event('drishti-session-ended'));
};

if (accessToken && !(tokenSession(accessToken)?.expires > Date.now())) endSession(accessToken);

api.interceptors.request.use((config) => {
  const destination = new URL(baseURL, window.location.origin);
  if (!approvedDestination(destination.href, import.meta.env.DEV)
      || new URL(config.url, destination).origin !== destination.origin) {
    throw new Error('Invalid API destination');
  }
  if (accessToken && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
}, (error) => { throw error; }, { synchronous: true });

api.interceptors.response.use((response) => {
  if (response.config.url === '/auth/logout') return response;
  const sent = response.config.headers.Authorization;
  if (sent && sent !== `Bearer ${accessToken}`) throw new axios.CanceledError('Session changed');
  return response;
}, (error) => {
  const sent = error.config?.headers?.Authorization;
  if (error.response?.status === 401 && sent && sent === `Bearer ${accessToken}`) {
    endSession(accessToken);
  }
  return Promise.reject(error);
});

export const analyzeImage = async (file) => {
  const formData = new FormData();
  formData.append('image', file);
  
  const response = await api.post('/ocr/analyze', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const startInspection = async (data) => {
  const formData = new URLSearchParams();
  formData.append('reference_date', data.reference_date);
  formData.append('product_category', data.product_category);
  formData.append('capture_plan_id', data.capture_plan_id);

  const response = await api.post('/inspections', formData, {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  return response.data;
};

export const getInspection = async (inspectionId) => {
  const response = await api.get(`/inspections/${inspectionId}`);
  return response.data;
};

export const getWorkflowSummary = async (inspectionId) => {
  const response = await api.get(`/inspections/${inspectionId}/workflow`);
  return response.data;
};

const editParams = revision => ({ expected_revision: revision });

export const finalizeInspection = async (inspectionId, revision) => {
  const response = await api.post(`/inspections/${inspectionId}/finalize`, null, { params: editParams(revision) });
  return response.data;
};

export const uploadCapture = async (inspectionId, viewId, file, revision) => {
  const formData = new FormData();
  formData.append('view_id', viewId);
  formData.append('image', file);
  
  const response = await api.post(`/inspections/${inspectionId}/captures`, formData, {
    params: editParams(revision),
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};

export const getCaptureImage = async (inspectionId, captureId) => {
  const response = await api.get(
    `/inspections/${inspectionId}/captures/${captureId}/image`,
    { responseType: 'blob' },
  );
  return response.data instanceof Blob
    ? response.data
    : new Blob([response.data], { type: response.headers['content-type'] || 'image/jpeg' });
};

export const confirmPackageInformation = async (inspectionId, revision) => {
  const response = await api.post(`/inspections/${inspectionId}/package-information/review`, null, { params: editParams(revision) });
  return response.data;
};

export const correctDeclaration = async (inspectionId, correction, revision) => {
  const response = await api.post(`/inspections/${inspectionId}/declaration-corrections`, correction, { params: editParams(revision) });
  return response.data;
};

export const updateInspectionContext = async (inspectionId, contextData, revision) => {
  const response = await api.put(`/inspections/${inspectionId}/context`, contextData, { params: editParams(revision) });
  return response.data;
};

export const getActivePlan = async () => {
  const response = await api.get('/inspections/plans/active');
  return response.data;
};

export const getReport = async (inspectionId) => {
  const response = await api.get(`/inspections/${inspectionId}/report`);
  return response.data;
};

async function downloadReport(inspectionId, format, mimeType, signature, filename) {
  const { data } = await api.get(`/inspections/${inspectionId}/report.${format}`, { responseType: 'blob' });
  if (!(data instanceof Blob) || data.type.split(';')[0] !== mimeType ||
      await data.slice(0, signature.length).text() !== signature) {
    throw new Error('Invalid report response');
  }
  const url = window.URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  }
}

export const downloadReportPdf = (inspectionId, filename) =>
  downloadReport(inspectionId, 'pdf', 'application/pdf', '%PDF-', filename || 'DRISHTI_Inspection_Report.pdf');

export const downloadReportDocx = (inspectionId, filename) =>
  downloadReport(inspectionId, 'docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'PK\x03\x04', filename || 'DRISHTI_Inspection_Report.docx');

export const getInspectionHistory = async (params = {}) => {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleanParams[key] = value;
    }
  }
  const response = await api.get('/inspections', { params: cleanParams });
  return response.data;
};

export const getDashboardSummary = async () => {
  const response = await api.get('/dashboard');
  return response.data;
};

export const registerUser = async ({ username, email, full_name, password }) => {
  const response = await api.post('/auth/register', {
    username,
    email,
    full_name,
    password,
  });
  return response.data;
};

export const loginUser = async ({ username, password }) => {
  const response = await api.post('/auth/login', { username, password });
  if (response.data?.access_token) {
    clearSessionState();
    storeToken(response.data.access_token);
  }
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const logoutUser = () => {
  const token = accessToken;
  if (!token) return;
  const revoke = api.post('/auth/logout', null, { timeout: 6000 });
  endSession(token);
  return revoke.catch(() => undefined);
};

export const downloadEvidencePackage = async (inspectionId, payload, filename = null) => {
  const response = await api.post(`/inspections/${inspectionId}/evidence_package`, payload, {
    responseType: 'blob',
  });
  const blob = new Blob([response.data], { type: 'application/zip' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename || 'DRISHTI_Evidence_Package.zip');
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    try {
      if (document.body.contains(link)) {
        document.body.removeChild(link);
      }
      window.URL.revokeObjectURL(url);
    } catch {}
  }, 1000);
};

export const getGroundedExplanation = async (query, domain, referenceDate) => {
  const response = await api.post('/rag/explain', {
    query,
    domain,
    reference_date: referenceDate
  });
  return response.data;
};

export const getRuleLibrary = async (params = {}) => {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleanParams[key] = value;
    }
  }
  const response = await api.get('/rag/rules', { params: cleanParams });
  return response.data;
};

export const reindexCorpus = async () => {
  const response = await api.post('/rag/reindex');
  return response.data;
};

export default api;

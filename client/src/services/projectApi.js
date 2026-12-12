import { api } from './api'

export const projectApi = {
  list: (params, signal) => api.get('/projects', { params, signal }).then(({ data }) => data),
  summary: (signal) => api.get('/projects/summary', { signal }).then(({ data }) => data.data),
  managers: (signal) => api.get('/projects/managers', { signal }).then(({ data }) => data.data),
  createManager: (details) => api.post('/projects/managers', details).then(({ data }) => data.data),
  get: (id, signal) => api.get(`/projects/${id}`, { signal }).then(({ data }) => data.data),
  create: (details) => api.post('/projects', details).then(({ data }) => data.data),
  update: (id, details) => api.put(`/projects/${id}`, details).then(({ data }) => data.data),
  updateProgress: (id, progress) => api.patch(`/projects/${id}/progress`, { progress }).then(({ data }) => data.data),
  remove: (id) => api.delete(`/projects/${id}`).then(({ data }) => data),
  team: (id, signal) => api.get(`/projects/${id}/team`, { signal }).then(({ data }) => data.data),
  eligibleMembers: (id, signal) => api.get(`/projects/${id}/team/eligible`, { signal }).then(({ data }) => data.data),
  addTeamMember: (id, userId) => api.post(`/projects/${id}/team`, { userId }).then(({ data }) => data.data),
  removeTeamMember: (id, userId) => api.delete(`/projects/${id}/team/${userId}`).then(({ data }) => data.data),
}

import { api } from '../../../lib/api'
export const resourceService = { list: (resource) => api.get(`/${resource}`), create: ({ resource, values }) => api.post(`/${resource}`, values), update: ({ resource, id, values }) => api.patch(`/${resource}/${id}`, values), remove: ({ resource, id }) => api.delete(`/${resource}/${id}`) }

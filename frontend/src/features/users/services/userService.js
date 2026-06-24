import { api } from '../../../lib/api'

export const userService = {
  list: () => api.get('/users'),
  create: (values) => api.post('/users', values),
  update: ({ id, values }) => api.patch(`/users/${id}`, values),
  clearOrders: () => api.delete('/orders/all'),
}

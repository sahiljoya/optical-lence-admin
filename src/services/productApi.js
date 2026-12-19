import { makeRequestAuth, uploadImageApi, downloadFileAuth } from "@/config/apiClient";

export const brandApi = {
  getBrands: () => makeRequestAuth("get", "/admin/brand/list"),
  createBrand: (data) => makeRequestAuth("post", "/admin/brand/create", data),
  updateBrand: (id, data) => makeRequestAuth("put", `/admin/brand/update/${id}`, data),
  deleteBrand: (id) => makeRequestAuth("delete", `/admin/brand/delete/${id}`),
  uploadImage: (file) => uploadImageApi(file),
};

export const productApi = {
  // Products list by item code (manual 21.1), brand cards, Export stock.
  listProducts: (params = {}) => makeRequestAuth("get", "/admin/products/list", params),
  productBrands: () => makeRequestAuth("get", "/admin/products/brands"),
  // Matrix & stock (manual 21.3)
  rangeOverview: (id) => makeRequestAuth("get", `/admin/products/${id}/overview`),
  setRangeDescription: (id, description) => makeRequestAuth("post", `/admin/products/${id}/description`, { description }),
  setMasterToAverage: (id, months, keepMonths) => makeRequestAuth("post", `/admin/products/${id}/set-master-average`, { months, keep_months: keepMonths }),
  stockMatrix: (id, place) => makeRequestAuth("get", `/admin/products/${id}/matrix`, { place }),
  powerDetail: (id, power) => makeRequestAuth("get", `/admin/products/${id}/power`, power),
  correctStock: (id, data) => makeRequestAuth("post", `/admin/products/${id}/correct-stock`, data),
  setPowerNA: (id, data) => makeRequestAuth("post", `/admin/products/${id}/na`, data),
  // Remove product (manual 21.4): an owner with the password, or a request from the purchase reviewer
  productRemoval: (id) => makeRequestAuth("get", `/admin/products/${id}/removal`),
  removeProduct: (id, data) => makeRequestAuth("post", `/admin/products/${id}/remove`, data),
  requestRemoval: (id, reason) => makeRequestAuth("post", `/admin/products/${id}/removal-request`, { reason }),
  exportStock: (params = {}) => downloadFileAuth(`/admin/products/export-stock?${new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString()}`, "stock.xlsx"),
  createProduct: (data) => makeRequestAuth("post", "/admin/product/create", data),
  // New product and Edit product details (manual 21.2 / 21.5)
  productFormOptions: () => makeRequestAuth("get", "/admin/products/form-options"),
  productEditData: (id) => makeRequestAuth("get", `/admin/products/${id}/edit-data`),
  changePowerRange: (id, powerRangeId) => makeRequestAuth("post", `/admin/products/${id}/power-range`, { power_range_id: powerRangeId }),
  updateProduct: (id, data) => makeRequestAuth("put", `/admin/product/update/${id}`, data),
  updateMatrix: (data) => makeRequestAuth("post", "/admin/product/matrix", data),
  generateMatrix: (data) => makeRequestAuth("post", "/admin/product/matrix/generate", data),
  findMyLens: (data) => makeRequestAuth("post", "/admin/product/find-my-lens", data),
  getProducts: (data) => makeRequestAuth("post", "/admin/product/list", data || {}),
  getProductDetail: (id) => makeRequestAuth("get", `/admin/product/detail/${id}`),
  getAgingStock: (params = {}) => makeRequestAuth("get", "/admin/product/aging-stock", params),
  setClearanceAction: (id, data) => makeRequestAuth("post", `/admin/product/${id}/clearance-action`, data),
  bulkExcelUpload: (formData) => makeRequestAuth("post", "/admin/product/bulk-excel-upload", formData, true),
  downloadMasterExcelTemplate: () => downloadFileAuth("/admin/product/bulk-excel-template", "product_master_template.xlsx"),
  downloadMatrixExcelTemplate: (productId, filename) => downloadFileAuth(`/admin/product/${productId}/matrix-excel-template`, filename || "stock_template.xlsx"),
  uploadMatrixExcel: (productId, formData) => makeRequestAuth("post", `/admin/product/${productId}/matrix-excel-upload`, formData, true),
};

export const warehouseApi = {
  createLocation: (data) => makeRequestAuth("post", "/admin/warehouse-location/create", data),
  getLocations: (data) => makeRequestAuth("post", "/admin/warehouse-location/list", data),
  bulkCreateRack: (data) => makeRequestAuth("post", "/admin/warehouse-location/bulk-create", data),
  getRackSummary: () => makeRequestAuth("get", "/admin/warehouse-location/racks-summary"),
  setRackStatus: (data) => makeRequestAuth("post", "/admin/warehouse-location/rack-status", data),
  deleteRack: (data) => makeRequestAuth("post", "/admin/warehouse-location/rack-delete", data),
  findOrCreateShelf: (data) => makeRequestAuth("post", "/admin/warehouse-location/find-or-create-shelf", data),
};

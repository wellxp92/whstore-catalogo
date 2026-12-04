import { eq, inArray, sql } from 'drizzle-orm';
import {
  CHRISTMAS_GIFT_NAME,
  CHRISTMAS_GIFT_SKU,
  isChristmasGiftProductName,
} from '../lib/christmasGift.ts';
import { db } from './index.ts';
import {
  customers,
  financialEntries,
  investments,
  orders,
  products,
  stockMovements,
  storeSettings,
} from './schema.ts';

export interface PdfStockRow {
  name: string;
  warrantyCode: string;
  stockCategory: string;
  purchasedQty: number;
  soldQty: number;
  stockQty: number;
  costPrice: number;
  suggestedPrice: number;
  salePrice: number;
  unitProfit: number;
  statusText: 'Disponível' | 'Última' | 'Esgotado';
}

export const PDF_STOCK_ROWS: PdfStockRow[] = [
  // Page 7
  { name: 'Brinco Organico Cícurlo', warrantyCode: 'CL1/0JJ', stockCategory: 'Aço Inoxidável', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 10, suggestedPrice: 26, salePrice: 25, unitProfit: 5, statusText: 'Última' },
  { name: 'Pulseira Aço Gotas', warrantyCode: 'PS1/8JJ', stockCategory: 'Aço Inoxidável', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 18, suggestedPrice: 36.4, salePrice: 30, unitProfit: 2, statusText: 'Última' },
  { name: 'Pulseira Folhas Aço', warrantyCode: 'PS1/5JJ', stockCategory: 'Aço Inoxidável', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 15, suggestedPrice: 32.5, salePrice: 30, unitProfit: 5, statusText: 'Última' },

  { name: 'Argola circulo cravejada G', warrantyCode: 'BR6/0', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Esgotado' },
  { name: 'Argola circulo cravejada M', warrantyCode: 'BR6/0', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 30, unitProfit: 0, statusText: 'Esgotado' },
  { name: 'Argola circulo cravejada p', warrantyCode: 'BR6/0', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 25, unitProfit: -5, statusText: 'Última' },
  { name: 'Argola Grande Cravejada', warrantyCode: 'BR3/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 30, suggestedPrice: 52, salePrice: 35, unitProfit: -5, statusText: 'Esgotado' },
  { name: 'Argola Pequena Cravejada', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 12, suggestedPrice: 28.6, salePrice: 25, unitProfit: 3, statusText: 'Última' },
  { name: 'Argola Pequena Torcida', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 12, suggestedPrice: 28.6, salePrice: 35, unitProfit: 13, statusText: 'Última' },
  { name: 'Argola Tripla pequena', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Última' },
  { name: 'Argola Vazada click', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Esgotado' },
  { name: 'Brinco Borboleta BABY', warrantyCode: 'BR7JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 7, suggestedPrice: 22.1, salePrice: 25, unitProfit: 8, statusText: 'Esgotado' },
  { name: 'Brinco Cereja BABY', warrantyCode: 'BR7JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 7, suggestedPrice: 22.1, salePrice: 25, unitProfit: 8, statusText: 'Última' },
  { name: 'Brinco Círculo Aço', warrantyCode: 'CL1/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 10, suggestedPrice: 26, salePrice: 25, unitProfit: 5, statusText: 'Última' },
  { name: 'Brinco earcuff cristal', warrantyCode: 'BR1/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 10, suggestedPrice: 26, salePrice: 30, unitProfit: 10, statusText: 'Esgotado' },
  { name: 'Brinco Elegante Azul Cravejado', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 37, unitProfit: 7, statusText: 'Esgotado' },
  { name: 'Brinco elegante gotas Pendentes', warrantyCode: 'BR1/5JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 15, suggestedPrice: 32.5, salePrice: 37, unitProfit: 12, statusText: 'Última' },
  { name: 'Brinco Elegante Ondas', warrantyCode: 'BR3/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 25, suggestedPrice: 45.5, salePrice: 37, unitProfit: 2, statusText: 'Esgotado' },
  { name: 'Brinco Flor rosa', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Última' },
  { name: 'Brinco Inspiração Rommanel fio liso', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 12, suggestedPrice: 28.6, salePrice: 37, unitProfit: 15, statusText: 'Última' },
  { name: 'Brinco Laço', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 12, suggestedPrice: 28.6, salePrice: 25, unitProfit: 3, statusText: 'Última' },
  { name: 'Brinco Meia Borboleta', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 12, suggestedPrice: 28.6, salePrice: 35, unitProfit: 13, statusText: 'Esgotado' },
  { name: 'Brinco Meia Lua', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Esgotado' },
  { name: 'Brinco Organico círculo', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Última' },
  { name: 'Brinco Organico Quadrado', warrantyCode: 'BR2/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 35, unitProfit: 5, statusText: 'Esgotado' },
  { name: 'Brinco Quadrado Cravejado', warrantyCode: 'BR1/2JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 12, suggestedPrice: 28.6, salePrice: 25, unitProfit: 3, statusText: 'Última' },
  { name: 'Brinco Virgínia', warrantyCode: 'BR1/5JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 15, suggestedPrice: 32.5, salePrice: 30, unitProfit: 5, statusText: 'Última' },
  { name: 'Trio de Argolas coração cravejado', warrantyCode: 'CL.4/0JJ', stockCategory: 'Brincos e Argolas Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 15, suggestedPrice: 32.5, salePrice: 25, unitProfit: 0, statusText: 'Esgotado' },

  { name: 'Argola Cravejada Pequena', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 26.2, suggestedPrice: 47.06, salePrice: 39, unitProfit: 2.8, statusText: 'Esgotado' },
  { name: 'Brinco Baby Holográfico', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 8.75, suggestedPrice: 24.38, salePrice: 25, unitProfit: 6.25, statusText: 'Última' },
  { name: 'Brinco Baby Verde Claro', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 8.75, suggestedPrice: 24.38, salePrice: 25, unitProfit: 6.25, statusText: 'Última' },
  { name: 'Brinco Holográfico', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 9.13, suggestedPrice: 24.87, salePrice: 25, unitProfit: 5.87, statusText: 'Esgotado' },
  { name: 'Brinco masculino 7mm', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 8.5, suggestedPrice: 24.05, salePrice: 20, unitProfit: 1.5, statusText: 'Esgotado' },
  { name: 'Brinco masculino 8mm', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 2, soldQty: 2, stockQty: 0, costPrice: 8.75, suggestedPrice: 24.38, salePrice: 25, unitProfit: 6.25, statusText: 'Esgotado' },
  { name: 'Brinco Trevo M', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 7, suggestedPrice: 22.1, salePrice: 22, unitProfit: 5, statusText: 'Última' },
  { name: 'Brinco Trevo P', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 7, suggestedPrice: 22.1, salePrice: 18, unitProfit: 1, statusText: 'Esgotado' },
  { name: 'Brinco Trevo Prata 925', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 15.85, suggestedPrice: 33.61, salePrice: 30, unitProfit: 4.15, statusText: 'Última' },
  { name: 'Brincos de prata par 925', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 0, suggestedPrice: 13, salePrice: 15, unitProfit: 5, statusText: 'Esgotado' },
  { name: 'Brincos par prata 925', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 0, suggestedPrice: 13, salePrice: 15, unitProfit: 5, statusText: 'Última' },
  { name: 'Piercing De nariz Torcido', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 4.7, suggestedPrice: 19.11, salePrice: 15, unitProfit: 0.3, statusText: 'Última' },
  { name: 'Piercing nariz cravejado', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 0, soldQty: 0, stockQty: 0, costPrice: 20, suggestedPrice: 39, salePrice: 30, unitProfit: 0, statusText: 'Esgotado' },
  { name: 'Piercing nariz ponto de luz', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 10, suggestedPrice: 26, salePrice: 25, unitProfit: 5, statusText: 'Última' },
  { name: 'Piercing raio cravejado', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 15, suggestedPrice: 32.5, salePrice: 25, unitProfit: 0, statusText: 'Esgotado' },
  { name: 'Trio de Argolas', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 19.8, suggestedPrice: 38.74, salePrice: 45, unitProfit: 15.2, statusText: 'Esgotado' },
  { name: 'Trios Comuns', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 7, soldQty: 4, stockQty: 3, costPrice: 10, suggestedPrice: 26, salePrice: 30, unitProfit: 10, statusText: 'Disponível' },
  { name: 'Trios trevo colorido', warrantyCode: '', stockCategory: 'Brincos e Piercing Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 30, unitProfit: 0, statusText: 'Última' },

  { name: 'Choker bolinha de cristal', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 53.9, suggestedPrice: 83.07, salePrice: 75, unitProfit: 11.1, statusText: 'Última' },
  { name: 'Choker estrela rosa', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 53.9, suggestedPrice: 83.07, salePrice: 75, unitProfit: 11.1, statusText: 'Última' },
  { name: 'Colar coração cravejado', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 53.3, suggestedPrice: 82.29, salePrice: 80, unitProfit: 16.7, statusText: 'Esgotado' },
  { name: 'Colar cruz P', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 27.37, suggestedPrice: 48.58, salePrice: 50, unitProfit: 12.63, statusText: 'Disponível' },
  { name: 'Colar Elo Coração', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 1, stockQty: 1, costPrice: 33.05, suggestedPrice: 55.96, salePrice: 60, unitProfit: 16.95, statusText: 'Última' },
  { name: 'Colar Infinito Cravejado', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 45.25, suggestedPrice: 71.83, salePrice: 65, unitProfit: 9.75, statusText: 'Última' },
  { name: 'Colar Menina', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 44, suggestedPrice: 70.2, salePrice: 75, unitProfit: 21, statusText: 'Última' },
  { name: 'Colar Menino', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 0, soldQty: 0, stockQty: 0, costPrice: 44.81, suggestedPrice: 71.25, salePrice: 75, unitProfit: 20.19, statusText: 'Esgotado' },
  { name: 'Colar Menino Cravejado', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 3, soldQty: 3, stockQty: 0, costPrice: 31.05, suggestedPrice: 53.36, salePrice: 60, unitProfit: 18.95, statusText: 'Esgotado' },
  { name: 'Colar nylon ponto de luz', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 6, soldQty: 2, stockQty: 4, costPrice: 9, suggestedPrice: 24.7, salePrice: 35, unitProfit: 16, statusText: 'Disponível' },
  // Page 8
  { name: 'Colar Ponto de luz Coração Azul', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 23.98, suggestedPrice: 44.17, salePrice: 45, unitProfit: 11.02, statusText: 'Última' },
  { name: 'Colar Ponto de Luz Cristal', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 23.98, suggestedPrice: 44.17, salePrice: 45, unitProfit: 11.02, statusText: 'Disponível' },
  { name: 'Colar Riviera Cristal', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 139.5, suggestedPrice: 194.35, salePrice: 180, unitProfit: 30.5, statusText: 'Última' },
  { name: 'Colar Tiffany coração', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 38.5, suggestedPrice: 63.05, salePrice: 65, unitProfit: 16.5, statusText: 'Disponível' },
  { name: 'Colar Tiffany Cravejado Prata 925', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 34.5, suggestedPrice: 57.85, salePrice: 70, unitProfit: 25.5, statusText: 'Disponível' },
  { name: 'Conj. Coração simples', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 1, stockQty: 1, costPrice: 28.95, suggestedPrice: 50.64, salePrice: 50, unitProfit: 11.05, statusText: 'Última' },
  { name: 'Conj. importado coração cravejado', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 63, suggestedPrice: 94.9, salePrice: 110, unitProfit: 37, statusText: 'Esgotado' },
  { name: 'Conj. Olho grego azul escuro', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 62.9, suggestedPrice: 94.77, salePrice: 100, unitProfit: 27.1, statusText: 'Última' },
  { name: 'Conj. trevo cravejado', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 75.35, suggestedPrice: 110.95, salePrice: 110, unitProfit: 24.65, statusText: 'Última' },
  { name: 'Conj. Trevo de luxo preto 40 cm FEM', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 118.6, suggestedPrice: 167.18, salePrice: 170, unitProfit: 41.4, statusText: 'Última' },
  { name: 'Conjunto Borboleta Prata 925', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 2, soldQty: 1, stockQty: 1, costPrice: 28.95, suggestedPrice: 50.64, salePrice: 50, unitProfit: 11.05, statusText: 'Última' },
  { name: 'Conjunto Importado Flor Rosa', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 63.45, suggestedPrice: 95.49, salePrice: 100, unitProfit: 26.55, statusText: 'Última' },
  { name: 'Conjunto Importado Gota Cristal', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 63, suggestedPrice: 94.9, salePrice: 100, unitProfit: 27, statusText: 'Última' },
  { name: 'Conjunto Importado Gota Verde', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 63, suggestedPrice: 94.9, salePrice: 100, unitProfit: 27, statusText: 'Última' },
  { name: 'Conjunto Ponto de Luz Cristal', warrantyCode: '', stockCategory: 'Colar e Conjunto Prata 925', purchasedQty: 3, soldQty: 0, stockQty: 3, costPrice: 28.95, suggestedPrice: 50.64, salePrice: 50, unitProfit: 11.05, statusText: 'Disponível' },

  { name: 'Colar Borboleta Cravejada', warrantyCode: 'CL3/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 30, suggestedPrice: 52, salePrice: 47, unitProfit: 7, statusText: 'Esgotado' },
  { name: 'Colar Coração Vazado', warrantyCode: 'CL2/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 25, suggestedPrice: 45.5, salePrice: 38, unitProfit: 3, statusText: 'Esgotado' },
  { name: 'Colar Duplo Coração', warrantyCode: 'CL5/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 50, suggestedPrice: 78, salePrice: 60, unitProfit: 0, statusText: 'Última' },
  { name: 'Colar Menina Cravejado', warrantyCode: 'BC3/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 30, suggestedPrice: 52, salePrice: 60, unitProfit: 20, statusText: 'Última' },
  { name: 'Colar Ponto de Luz Cristal Ouro', warrantyCode: 'CL2/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 2, soldQty: 1, stockQty: 1, costPrice: 25, suggestedPrice: 45.5, salePrice: 38, unitProfit: 3, statusText: 'Última' },
  { name: 'Conj. Borboleta Trio', warrantyCode: 'CL.4/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 45, suggestedPrice: 71.5, salePrice: 80, unitProfit: 25, statusText: 'Esgotado' },
  { name: 'Conj. Borboleta Unitária', warrantyCode: 'CL4/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 45, suggestedPrice: 71.5, salePrice: 80, unitProfit: 25, statusText: 'Última' },
  { name: 'Conj. Cordão Baiano choker + Pulseira', warrantyCode: 'CL.5/0J.J + CL3/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 80, suggestedPrice: 117, salePrice: 110, unitProfit: 20, statusText: 'Esgotado' },
  { name: 'Conj. Gota Cravejada Cristal', warrantyCode: 'CL4/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 45, suggestedPrice: 71.5, salePrice: 80, unitProfit: 25, statusText: 'Última' },
  { name: 'Conj. infantil minie', warrantyCode: 'CL.3/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 35, suggestedPrice: 58.5, salePrice: 65, unitProfit: 20, statusText: 'Última' },
  { name: 'Conj. Laço Cravejado', warrantyCode: 'CL.4/5JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 45, suggestedPrice: 71.5, salePrice: 80, unitProfit: 25, statusText: 'Última' },
  { name: 'Conj. trevo preto', warrantyCode: 'CL.4/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 40, suggestedPrice: 65, salePrice: 60, unitProfit: 10, statusText: 'Esgotado' },
  { name: 'Escapulário N carmo SC Jesus', warrantyCode: 'CL5/0JJ', stockCategory: 'Colares e Conjuntos Banhados á Ouro', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 50, suggestedPrice: 78, salePrice: 100, unitProfit: 40, statusText: 'Disponível' },

  { name: 'Conj. Trevo de luxo 70cm MASCULINO', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 139.65, suggestedPrice: 194.55, salePrice: 220, unitProfit: 70.35, statusText: 'Esgotado' },
  { name: 'Corr. 1.3mm 3x1 70cm', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 56.49, suggestedPrice: 86.44, salePrice: 90, unitProfit: 23.51, statusText: 'Última' },
  { name: 'Corr. 2mm grummet 70 cm', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 58.8, suggestedPrice: 89.44, salePrice: 120, unitProfit: 51.2, statusText: 'Última' },
  { name: 'Corr. 3mm grummet 70cm', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 108.75, suggestedPrice: 154.38, salePrice: 190, unitProfit: 71.25, statusText: 'Esgotado' },
  { name: 'Corr. 4mm grummet 70cm', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 167.42, suggestedPrice: 230.65, salePrice: 260, unitProfit: 82.58, statusText: 'Última' },
  { name: 'Pulseira 3mm grummet', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 36.16, suggestedPrice: 60.01, salePrice: 70, unitProfit: 23.84, statusText: 'Última' },
  { name: 'Pulseira 2mm grummet', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 23.5, suggestedPrice: 43.55, salePrice: 50, unitProfit: 16.5, statusText: 'Última' },
  { name: 'Pulseira 4mm grummet', warrantyCode: '', stockCategory: 'Correntaria Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 54.82, suggestedPrice: 84.27, salePrice: 90, unitProfit: 25.18, statusText: 'Última' },

  { name: 'Embalagem para Presente', warrantyCode: '', stockCategory: 'Embalagens', purchasedQty: 100, soldQty: 7, stockQty: 93, costPrice: 1.5, suggestedPrice: 14.95, salePrice: 6, unitProfit: -5.5, statusText: 'Disponível' },
  { name: 'Flanela Mágica', warrantyCode: '', stockCategory: 'Embalagens e Limpa Prata', purchasedQty: 30, soldQty: 0, stockQty: 30, costPrice: 0.82, suggestedPrice: 14.07, salePrice: 6, unitProfit: -4.82, statusText: 'Disponível' },
  { name: 'Limpa Prata NOX', warrantyCode: '', stockCategory: 'Embalagens e Limpa Prata', purchasedQty: 0, soldQty: 0, stockQty: 0, costPrice: 7, suggestedPrice: 22.1, salePrice: 20, unitProfit: 3, statusText: 'Esgotado' },
  { name: 'Porta Joias', warrantyCode: '', stockCategory: 'Embalagens e Limpa Prata', purchasedQty: 5, soldQty: 3, stockQty: 2, costPrice: 7.26, suggestedPrice: 22.44, salePrice: 22, unitProfit: 4.74, statusText: 'Disponível' },

  { name: 'Pulseira Bolinhas', warrantyCode: 'PS2/0JJ', stockCategory: 'Pulseiras Banhadas á Ouro', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20, suggestedPrice: 39, salePrice: 33, unitProfit: 3, statusText: 'Última' },

  { name: 'Pulseira BABY Coração', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 20.1, suggestedPrice: 39.13, salePrice: 45, unitProfit: 14.9, statusText: 'Última' },
  { name: 'Pulseira BABY FIGA', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 23.2, suggestedPrice: 43.16, salePrice: 45, unitProfit: 11.8, statusText: 'Esgotado' },
  { name: 'Pulseira Bolinha Prata 925', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 2, soldQty: 0, stockQty: 2, costPrice: 17.1, suggestedPrice: 35.23, salePrice: 40, unitProfit: 12.9, statusText: 'Disponível' },
  { name: 'Pulseira Borboleta Rosa', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 61.97, suggestedPrice: 93.56, salePrice: 85, unitProfit: 13.03, statusText: 'Esgotado' },
  { name: 'Pulseira Cadeado', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 26.6, suggestedPrice: 47.58, salePrice: 45, unitProfit: 8.4, statusText: 'Última' },
  { name: 'Pulseira Elo Coração', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 2, soldQty: 1, stockQty: 1, costPrice: 16.97, suggestedPrice: 35.06, salePrice: 30, unitProfit: 3.03, statusText: 'Última' },
  { name: 'Pulseira Infinito Cravejada', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 30.2, suggestedPrice: 52.26, salePrice: 55, unitProfit: 14.8, statusText: 'Última' },
  { name: 'Pulseira Olho grego claro', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 24.85, suggestedPrice: 45.31, salePrice: 45, unitProfit: 10.15, statusText: 'Última' },
  { name: 'Pulseira Riviera colorida', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 55.85, suggestedPrice: 85.6, salePrice: 100, unitProfit: 34.15, statusText: 'Última' },
  { name: 'Pulseira Riviera Cristall', warrantyCode: '', stockCategory: 'Pulseiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 63.25, suggestedPrice: 95.23, salePrice: 100, unitProfit: 26.75, statusText: 'Última' },

  { name: 'Atlantis Fem', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 70, suggestedPrice: 104, salePrice: 120, unitProfit: 40, statusText: 'Esgotado' },
  { name: 'Bvgari', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 75, suggestedPrice: 110.5, salePrice: 140, unitProfit: 55, statusText: 'Esgotado' },
  { name: 'Lacoste Cinza', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 70, suggestedPrice: 104, salePrice: 130, unitProfit: 50, statusText: 'Esgotado' },
  { name: 'Relógio Casio Fem', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 2, soldQty: 2, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 110, unitProfit: 35, statusText: 'Esgotado' },
  { name: 'Relógio Casio Fem Dourado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 65, suggestedPrice: 97.5, salePrice: 120, unitProfit: 45, statusText: 'Última' },
  { name: 'Relógio Casio Fem Dourado 2 em 1 (ponteiro e digital)', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 130, unitProfit: 55, statusText: 'Esgotado' },
  // Page 9
  { name: 'Relógio Casio Fem Prata', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 120, unitProfit: 45, statusText: 'Esgotado' },
  { name: 'Relógio Casio Quadrado Dourado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 120, unitProfit: 45, statusText: 'Esgotado' },
  { name: 'Relógio Citizen Prata Fundo Preto', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 95, suggestedPrice: 136.5, salePrice: 160, unitProfit: 55, statusText: 'Última' },
  { name: 'Relógio Citizen Prata/Dourado Fundo de vidro', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 95, suggestedPrice: 136.5, salePrice: 160, unitProfit: 55, statusText: 'Última' },
  { name: 'Relógio G-Shock', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 45, suggestedPrice: 71.5, salePrice: 100, unitProfit: 45, statusText: 'Esgotado' },
  { name: 'Relógio Hilfiger Dourado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 130, unitProfit: 55, statusText: 'Esgotado' },
  { name: 'Relógio Hublot', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 80, suggestedPrice: 117, salePrice: 130, unitProfit: 40, statusText: 'Esgotado' },
  { name: 'Relógio Hublot Cinza Fundo Azul', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 80, suggestedPrice: 117, salePrice: 130, unitProfit: 40, statusText: 'Última' },
  { name: 'Relógio Michael Kors Dourado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 65, suggestedPrice: 97.5, salePrice: 130, unitProfit: 55, statusText: 'Esgotado' },
  { name: 'Relógio Movado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 85, suggestedPrice: 123.5, salePrice: 125, unitProfit: 30, statusText: 'Última' },
  { name: 'Relógio Rolex Dourado', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 85, suggestedPrice: 123.5, salePrice: 125, unitProfit: 30, statusText: 'Última' },
  { name: 'Relógio Rolex Prata Fundo de vidro', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 95, suggestedPrice: 136.5, salePrice: 160, unitProfit: 55, statusText: 'Última' },
  { name: 'Relógio Rolex Prata Fundo Preto', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 95, suggestedPrice: 136.5, salePrice: 160, unitProfit: 55, statusText: 'Última' },
  { name: 'Relógio Rolex Prata/Dourado fundo de vidro', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 95, suggestedPrice: 136.5, salePrice: 160, unitProfit: 55, statusText: 'Última' },
  { name: 'Relógio Tissot Azul', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 85, suggestedPrice: 123.5, salePrice: 125, unitProfit: 30, statusText: 'Última' },
  { name: 'Relógio Tissot Prata', warrantyCode: '', stockCategory: 'Relógios', purchasedQty: 1, soldQty: 1, stockQty: 0, costPrice: 90, suggestedPrice: 130, salePrice: 150, unitProfit: 50, statusText: 'Esgotado' },

  { name: 'Tornozeleira Elo coração', warrantyCode: '', stockCategory: 'Tornozeleiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 22.4, suggestedPrice: 42.12, salePrice: 40, unitProfit: 7.6, statusText: 'Última' },
  { name: 'Tornozeleira olho grego', warrantyCode: '', stockCategory: 'Tornozeleiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 22.35, suggestedPrice: 42.06, salePrice: 40, unitProfit: 7.65, statusText: 'Última' },
  { name: 'Tornozeleira Pipoca', warrantyCode: '', stockCategory: 'Tornozeleiras Prata 925', purchasedQty: 1, soldQty: 0, stockQty: 1, costPrice: 22.85, suggestedPrice: 42.71, salePrice: 40, unitProfit: 7.15, statusText: 'Última' },
];

// Explicit mapping between Supabase catalog ID and PDF stock row index/name
const SUPABASE_TO_PDF_NAME: Record<string, string> = {
  'prod-1793657783382': 'Embalagem para Presente',
  'prod-1793492650697': 'Limpa Prata NOX',
  'prod-1793558111884': 'Porta Joias',
  'prod-1793656600250': 'Argola Pequena Torcida',
  'prod-1793573157729': 'Argola Pequena Cravejada',
  'prod-1793657242502': 'Brinco Elegante Azul Cravejado',
  'prod-1793823201091': 'Brinco Cereja BABY',
  'prod-1793657414478': 'Brinco Quadrado Cravejado',
  'prod-1793657359735': 'Brinco Laço',
  'prod-1793657085883': 'Brinco Flor rosa',
  'prod-1793657016829': 'Brinco Inspiração Rommanel fio liso',
  'prod-1793920388290': 'Brinco Organico círculo',
  'prod-1793920552684': 'Brinco Organico Cícurlo',
  'prod-6': 'Brinco Virgínia',
  'prod-1793656968791': 'Brinco elegante gotas Pendentes',
  'prod-1794351958746': 'Argola Cravejada Pequena',
  'prod-1794353656102': 'Brinco Baby Holográfico',
  'prod-1794353532132': 'Brinco Baby Verde Claro',
  'prod-1793298646221': 'Brinco Trevo M',
  'prod-1793301400729': 'Brinco Holográfico',
  'prod-1794353877465': 'Brinco Trevo Prata 925',
  'prod-1793318933593': 'Trio de Argolas',
  'prod-1793296852788': 'Brincos par prata 925',
  'prod-1793724718539': 'Brinco masculino 7mm',
  'prod-1793724809753': 'Brinco masculino 8mm',
  'prod-1793656019389': 'Colar Duplo Coração',
  'prod-1793823530472': 'Colar Menina Cravejado',
  'prod-1793557127588': 'Colar coração cravejado',
  'prod-1793300612217': 'Choker estrela rosa',
  'prod-1793725040767': 'Colar Infinito Cravejado',
  'prod-1793297317470': 'Colar Menina',
  'prod-1794357622932': 'Colar Menino Cravejado',
  'prod-1794350330362': 'Colar nylon ponto de luz',
  'prod-1793299198124': 'Colar Ponto de luz Coração Azul',
  'prod-1793299296929': 'Colar Tiffany coração',
  'prod-1794354073037': 'Colar Tiffany Cravejado Prata 925',
  'prod-1793822310190': 'Colar Riviera Cristal',
  'prod-8': 'Conj. Borboleta Unitária',
  'prod-1793657577637': 'Conj. Gota Cravejada Cristal',
  'prod-1793558483680': 'Conj. infantil minie',
  'prod-1793558686961': 'Conj. Laço Cravejado',
  'prod-1794353273641': 'Conjunto Borboleta Prata 925',
  'prod-1793300666071': 'Conj. Coração simples',
  'prod-1793299829065': 'Colar Elo Coração',
  'prod-5': 'Conj. importado coração cravejado',
  'prod-1794404235164': 'Conjunto Importado Flor Rosa',
  'prod-1794432662533': 'Conjunto Importado Gota Cristal',
  'prod-1794432563361': 'Conjunto Importado Gota Verde',
  'prod-4': 'Conj. Olho grego azul escuro',
  'prod-1793556543424': 'Conjunto Ponto de Luz Cristal',
  'prod-3': 'Conj. Trevo de luxo preto 40 cm FEM',
  'prod-1793657879459': 'Escapulário N carmo SC Jesus',
  'prod-1793299701213': 'Corr. 1.3mm 3x1 70cm',
  'prod-1793822697882': 'Colar cruz P',
  'prod-1793318050332': 'Corr. 2mm grummet 70 cm',
  'prod-1793300885528': 'Corr. 3mm grummet 70cm',
  'prod-1793301345002': 'Corr. 4mm grummet 70cm',
  'prod-1793724432371': 'Piercing raio cravejado',
  'prod-1794351799620': 'Piercing De nariz Torcido',
  'prod-1793298732834': 'Piercing nariz ponto de luz',
  'prod-1794351050338': 'Pulseira BABY Coração',
  'prod-1794350925575': 'Pulseira BABY FIGA',
  'prod-1794352976608': 'Pulseira Bolinha Prata 925',
  'prod-1793557707746': 'Pulseira Borboleta Rosa',
  'prod-1794352817889': 'Pulseira Cadeado',
  'prod-1794350743629': 'Pulseira Olho grego claro',
  'prod-1793557490497': 'Pulseira Riviera colorida',
  'prod-1793824104870': 'Pulseira Riviera Cristall',
  'prod-1793573533884': 'Pulseira Bolinhas',
  'prod-1793908564827': 'Pulseira Folhas Aço',
  'prod-1793908231886': 'Pulseira Aço Gotas',
  'prod-1794263835499': 'Relógio Casio Fem Dourado',
  'prod-1794263240190': 'Relógio Casio Fem Dourado 2 em 1 (ponteiro e digital)',
  'prod-1794311417965': 'Relógio Casio Quadrado Dourado',
  'prod-1794263663913': 'Relógio Casio Fem Prata',
  'prod-1793555783202': 'Relógio Casio Fem',
  'prod-1794262674720': 'Relógio Hilfiger Dourado',
  'prod-1794262933664': 'Relógio Michael Kors Dourado',
  'prod-1794312715630': 'Relógio Citizen Prata Fundo Preto',
  'prod-1794253645565': 'Relógio Citizen Prata/Dourado Fundo de vidro',
  'prod-1794251807856': 'Relógio G-Shock',
  'prod-1794260583375': 'Relógio Hublot',
  'prod-1794313431980': 'Relógio Hublot Cinza Fundo Azul',
  'prod-1794262456312': 'Relógio Movado',
  'prod-1793556343423': 'Relógio Rolex Dourado',
  'prod-1794254859342': 'Relógio Rolex Prata Fundo de vidro',
  'prod-1794314555440': 'Relógio Rolex Prata Fundo Preto',
  'prod-1794248893238': 'Relógio Rolex Prata/Dourado fundo de vidro',
  'prod-1': 'Relógio Tissot Prata',
  'prod-2': 'Relógio Tissot Azul',
  'prod-1794351339390': 'Tornozeleira Pipoca',
  'prod-1794351224805': 'Tornozeleira Elo coração',
  'prod-1794351466357': 'Tornozeleira olho grego',
  'prod-1794351554901': 'Trios trevo colorido',
  'prod-1794352447342': 'Trios Comuns',
};

export interface PdfCustomerRow {
  name: string;
  phone: string;
  preferences: string;
  purchasesCount: number;
  totalSpent: number;
  shippingPaid: number;
  lastPurchaseDate: string; // YYYY-MM-DD
  pieceTypesSummary: string;
}

export const PDF_CUSTOMERS: PdfCustomerRow[] = [
  { name: 'Anderson', phone: '81989930618', preferences: '', purchasesCount: 2, totalSpent: 180, shippingPaid: 0, lastPurchaseDate: '2026-10-22', pieceTypesSummary: 'Acessório (1), Relógio (1)' },
  { name: 'Andrea', phone: '', preferences: '', purchasesCount: 2, totalSpent: 377, shippingPaid: 0, lastPurchaseDate: '2026-08-31', pieceTypesSummary: 'Brinco (2), Conjunto (2), Acessório (1), Colar (1), Pulseira (1)' },
  { name: 'Ariane', phone: '', preferences: '', purchasesCount: 2, totalSpent: 300, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Relógio (1), Colar (1), Pulseira (1), Conjunto (1), Acessório (1)' },
  { name: 'Camily', phone: '81984029866', preferences: '', purchasesCount: 1, totalSpent: 25, shippingPaid: 0, lastPurchaseDate: '2026-10-17', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Carlos', phone: '81997906017', preferences: '', purchasesCount: 4, totalSpent: 820, shippingPaid: 0, lastPurchaseDate: '2026-11-05', pieceTypesSummary: 'Relógio (3), Conjunto (2), Colar (1), Pulseira (1)' },
  { name: 'Carol botafogo', phone: '81973400004', preferences: '', purchasesCount: 1, totalSpent: 120, shippingPaid: 10, lastPurchaseDate: '2026-11-19', pieceTypesSummary: 'Colar (1), Conjunto (1)' },
  { name: 'Cíntia', phone: '81992657148', preferences: '', purchasesCount: 2, totalSpent: 90, shippingPaid: 0, lastPurchaseDate: '2026-09-26', pieceTypesSummary: 'Conjunto (1), Acessório (1), Brinco (1)' },
  { name: 'Claudete', phone: '81992249739', preferences: '', purchasesCount: 1, totalSpent: 81, shippingPaid: 0, lastPurchaseDate: '2026-10-10', pieceTypesSummary: 'Brinco (1), Conjunto (1), Acessório (1)' },
  { name: 'Débora', phone: '81989875484', preferences: '', purchasesCount: 3, totalSpent: 120, shippingPaid: 0, lastPurchaseDate: '2026-11-19', pieceTypesSummary: 'Brinco (2), Pulseira (1)' },
  { name: 'Diana', phone: '81994123049', preferences: '', purchasesCount: 2, totalSpent: 145, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Colar (1), Relógio (1)' },
  { name: 'Duda conveniência', phone: '', preferences: '', purchasesCount: 2, totalSpent: 141, shippingPaid: 5, lastPurchaseDate: '2026-11-15', pieceTypesSummary: 'Pulseira (1), Acessório (1), Brinco (1)' },
  { name: 'Dudu', phone: '83991216137', preferences: '', purchasesCount: 1, totalSpent: 40, shippingPaid: 0, lastPurchaseDate: '2026-10-04', pieceTypesSummary: 'Colar (1), Acessório (1)' },
  { name: 'Elber', phone: '81988929395', preferences: '', purchasesCount: 1, totalSpent: 97, shippingPaid: 0, lastPurchaseDate: '2026-09-17', pieceTypesSummary: 'Colar (1), Acessório (1)' },
  { name: 'Eudes', phone: '81973281050', preferences: '', purchasesCount: 1, totalSpent: 120, shippingPaid: 0, lastPurchaseDate: '2026-08-26', pieceTypesSummary: 'Relógio (1)' },
  { name: 'Evellyn', phone: '81989111263', preferences: '', purchasesCount: 6, totalSpent: 564, shippingPaid: 0, lastPurchaseDate: '2026-11-18', pieceTypesSummary: 'Brinco (3), Relógio (2), Colar (2), Pulseira (2), Acessório (1)' },
  { name: 'Fernanda', phone: '81993982500', preferences: '', purchasesCount: 7, totalSpent: 656, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Conjunto (3), Relógio (1), Colar (1), Brinco (1), Pulseira (1)' },
  { name: 'Gabi', phone: '81991064947', preferences: '', purchasesCount: 3, totalSpent: 172, shippingPaid: 0, lastPurchaseDate: '2026-11-18', pieceTypesSummary: 'Brinco (1), Acessório (1), Colar (1)' },
  { name: 'Gil Posto', phone: '', preferences: '', purchasesCount: 1, totalSpent: 100, shippingPaid: 0, lastPurchaseDate: '2026-09-11', pieceTypesSummary: 'Colar (1)' },
  { name: 'Gleicinho', phone: '81973167819', preferences: '', purchasesCount: 1, totalSpent: 45, shippingPaid: 0, lastPurchaseDate: '2026-08-04', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Glisi', phone: '81989755980', preferences: '', purchasesCount: 5, totalSpent: 723, shippingPaid: 0, lastPurchaseDate: '2026-11-10', pieceTypesSummary: 'Brinco (3), Relógio (2), Acessório (2), Pulseira (1)' },
  { name: 'Gustavo', phone: '81994339060', preferences: '', purchasesCount: 3, totalSpent: 465, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Colar (2), Relógio (1), Conjunto (1), Acessório (1), Brinco (1)' },
  { name: 'Jayane', phone: '81993200520', preferences: '', purchasesCount: 1, totalSpent: 27, shippingPaid: 0, lastPurchaseDate: '2026-10-01', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Joab trabalho', phone: '81988895422', preferences: '', purchasesCount: 2, totalSpent: 183, shippingPaid: 7, lastPurchaseDate: '2026-11-02', pieceTypesSummary: 'Colar (1), Acessório (1), Pulseira (1)' },
  { name: 'João Victor', phone: '', preferences: '', purchasesCount: 2, totalSpent: 65, shippingPaid: 0, lastPurchaseDate: '2026-11-16', pieceTypesSummary: 'Brinco (2)' },
  { name: 'Joseane', phone: '81994257905', preferences: '', purchasesCount: 4, totalSpent: 386, shippingPaid: 0, lastPurchaseDate: '2026-10-24', pieceTypesSummary: 'Brinco (4), Acessório (1), Colar (1), Pulseira (1)' },
  { name: 'Joyce', phone: '81992576196', preferences: '', purchasesCount: 1, totalSpent: 46, shippingPaid: 0, lastPurchaseDate: '2026-09-29', pieceTypesSummary: 'Pulseira (1), Acessório (1)' },
  { name: 'Kaio de Cíntia', phone: '', preferences: '', purchasesCount: 1, totalSpent: 220, shippingPaid: 0, lastPurchaseDate: '2026-08-07', pieceTypesSummary: 'Pulseira (1), Conjunto (1), Acessório (1)' },
  { name: 'Kayo Rodrigo', phone: '81983570237', preferences: '', purchasesCount: 3, totalSpent: 428, shippingPaid: 0, lastPurchaseDate: '2026-09-23', pieceTypesSummary: 'Relógio (3), Brinco (1), Acessório (1)' },
  { name: 'Lala', phone: '', preferences: '', purchasesCount: 1, totalSpent: 35, shippingPaid: 0, lastPurchaseDate: '2026-10-23', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Leila', phone: '81983068941', preferences: '', purchasesCount: 2, totalSpent: 67, shippingPaid: 0, lastPurchaseDate: '2026-11-18', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Letícia romualdo', phone: '', preferences: '', purchasesCount: 1, totalSpent: 100, shippingPaid: 0, lastPurchaseDate: '2026-09-02', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Luana', phone: '81999512683', preferences: '', purchasesCount: 1, totalSpent: 45, shippingPaid: 0, lastPurchaseDate: '2026-08-29', pieceTypesSummary: 'Colar (1)' },
  { name: 'Marcos', phone: '81986044892', preferences: '', purchasesCount: 1, totalSpent: 130, shippingPaid: 0, lastPurchaseDate: '2026-08-06', pieceTypesSummary: 'Relógio (1)' },
  { name: 'Maria Eduarda', phone: '81995179702', preferences: '', purchasesCount: 1, totalSpent: 185, shippingPaid: 0, lastPurchaseDate: '2026-10-14', pieceTypesSummary: 'Relógio (1), Brinco (1)' },
  { name: 'Melissa e Vitória', phone: '', preferences: '', purchasesCount: 1, totalSpent: 80, shippingPaid: 0, lastPurchaseDate: '2026-08-30', pieceTypesSummary: 'Colar (1)' },
  { name: 'Milena', phone: '81982098579', preferences: '', purchasesCount: 1, totalSpent: 275, shippingPaid: 0, lastPurchaseDate: '2026-08-07', pieceTypesSummary: 'Colar (1), Conjunto (1)' },
  { name: 'Milly', phone: '', preferences: '', purchasesCount: 3, totalSpent: 555, shippingPaid: 0, lastPurchaseDate: '2026-08-26', pieceTypesSummary: 'Pulseira (2), Conjunto (2), Colar (1)' },
  { name: 'Nailton Posto', phone: '81993210297', preferences: '', purchasesCount: 1, totalSpent: 190, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Colar (1)' },
  { name: 'Narjara', phone: '81987831011', preferences: '', purchasesCount: 8, totalSpent: 602, shippingPaid: 0, lastPurchaseDate: '2026-11-14', pieceTypesSummary: 'Brinco (4), Acessório (4), Colar (2), Relógio (1), Conjunto (1)' },
  { name: 'Nick', phone: '81973197606', preferences: '', purchasesCount: 1, totalSpent: 45, shippingPaid: 0, lastPurchaseDate: '2026-09-22', pieceTypesSummary: 'Brinco (1)' },
  { name: 'Niel', phone: '', preferences: '', purchasesCount: 1, totalSpent: 70, shippingPaid: 0, lastPurchaseDate: '2026-09-14', pieceTypesSummary: 'Pulseira (1)' },
  { name: 'Pedrinho', phone: '81981372863', preferences: '', purchasesCount: 2, totalSpent: 270, shippingPaid: 0, lastPurchaseDate: '2026-10-09', pieceTypesSummary: 'Relógio (2)' },
  { name: 'Priscila', phone: '81999131150', preferences: '', purchasesCount: 1, totalSpent: 260, shippingPaid: 0, lastPurchaseDate: '2026-08-07', pieceTypesSummary: 'Relógio (1)' },
  { name: 'Priscila Cléber', phone: '', preferences: '', purchasesCount: 1, totalSpent: 60, shippingPaid: 0, lastPurchaseDate: '2026-09-11', pieceTypesSummary: 'Colar (1)' },
  { name: 'Raí Botafogo', phone: '81993247991', preferences: '', purchasesCount: 1, totalSpent: 150, shippingPaid: 0, lastPurchaseDate: '2026-11-13', pieceTypesSummary: 'Relógio (1)' },
  { name: 'Rayssa Posto', phone: '81973202612', preferences: '', purchasesCount: 2, totalSpent: 115, shippingPaid: 0, lastPurchaseDate: '2026-09-17', pieceTypesSummary: 'Brinco (1), Conjunto (1)' },
  { name: 'Sellena', phone: '81973270570', preferences: '', purchasesCount: 3, totalSpent: 117, shippingPaid: 0, lastPurchaseDate: '2026-10-29', pieceTypesSummary: 'Acessório (2), Colar (1)' },
  { name: 'Solene', phone: '', preferences: '', purchasesCount: 4, totalSpent: 222, shippingPaid: 0, lastPurchaseDate: '2026-11-18', pieceTypesSummary: 'Colar (2), Brinco (1), Pulseira (1), Conjunto (1), Acessório (1)' },
  { name: 'Taffine', phone: '81999668543', preferences: '', purchasesCount: 6, totalSpent: 315, shippingPaid: 0, lastPurchaseDate: '2026-09-23', pieceTypesSummary: 'Brinco (3), Acessório (2), Conjunto (2)' },
  { name: 'Tia gracinha', phone: '', preferences: '', purchasesCount: 1, totalSpent: 100, shippingPaid: 0, lastPurchaseDate: '2026-08-13', pieceTypesSummary: 'Brinco (1), Colar (1), Conjunto (1)' },
  { name: 'Wanelly', phone: '', preferences: '', purchasesCount: 2, totalSpent: 207, shippingPaid: 0, lastPurchaseDate: '2026-11-14', pieceTypesSummary: 'Brinco (2), Relógio (1), Acessório (1)' },
  { name: 'Wellington', phone: '81989098300', preferences: '', purchasesCount: 1, totalSpent: 140, shippingPaid: 0, lastPurchaseDate: '2026-08-06', pieceTypesSummary: 'Relógio (1)' },
  { name: 'Wesllys/ Nego', phone: '81994023305', preferences: '', purchasesCount: 1, totalSpent: 116, shippingPaid: 0, lastPurchaseDate: '2026-10-30', pieceTypesSummary: 'Conjunto (1), Brinco (1), Acessório (1)' },
  { name: 'Williane Glisi', phone: '81973328383', preferences: '', purchasesCount: 2, totalSpent: 47, shippingPaid: 0, lastPurchaseDate: '2026-11-05', pieceTypesSummary: 'Brinco (2)' },
  { name: 'Zane Mãe Fer', phone: '', preferences: '', purchasesCount: 1, totalSpent: 81, shippingPaid: 0, lastPurchaseDate: '2026-10-05', pieceTypesSummary: 'Brinco (1), Colar (1), Acessório (1)' },
];

export interface PdfOrderRow {
  saleDate: string; // YYYY-MM-DD
  billingMonth: string; // YYYY-MM
  customerName: string;
  itemsSummary: string;
  warrantyCodes: string;
  subtotal: number;
  couponDiscount: string;
  shippingCost: number;
  totalAmount: number;
  paymentMethod: string;
  paymentDate: string | null;
  situacao: 'Pago' | 'Parcial' | 'Pendente';
  paidAmount: number;
  remainingAmount: number;
}

export const PDF_ORDERS: PdfOrderRow[] = [
  // Page 4 (61 rows)
  { saleDate: '2026-11-19', billingMonth: '2026-11', customerName: 'Débora', itemsSummary: '1× Pulseira BABY FIGA', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: '', paymentDate: '2026-11-19', situacao: 'Pendente', paidAmount: 0, remainingAmount: 45 },
  { saleDate: '2026-11-19', billingMonth: '2026-11', customerName: 'Carol botafogo', itemsSummary: '1× Colar Menino Cravejado, 1× Conjunto Borboleta Prata 925', warrantyCodes: '', subtotal: 110, couponDiscount: '', shippingCost: 10, totalAmount: 120, paymentMethod: 'Pix', paymentDate: '2026-11-19', situacao: 'Pago', paidAmount: 120, remainingAmount: 0 },
  { saleDate: '2026-11-18', billingMonth: '2026-11', customerName: 'Gabi', itemsSummary: 'Trio de Brincos Preto', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: '', paymentDate: '2026-11-18', situacao: 'Pendente', paidAmount: 0, remainingAmount: 30 },
  { saleDate: '2026-11-18', billingMonth: '2026-11', customerName: 'Débora', itemsSummary: '1× Piercing raio cravejado', warrantyCodes: '', subtotal: 25, couponDiscount: '', shippingCost: 0, totalAmount: 25, paymentMethod: '', paymentDate: '2026-11-18', situacao: 'Pendente', paidAmount: 0, remainingAmount: 25 },
  { saleDate: '2026-11-18', billingMonth: '2026-11', customerName: 'Solene', itemsSummary: 'Trio de Brincos Cristal', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: '', paymentDate: '2026-11-18', situacao: 'Pendente', paidAmount: 0, remainingAmount: 30 },
  { saleDate: '2026-11-18', billingMonth: '2026-11', customerName: 'Leila', itemsSummary: 'Trio Comuns Quadrado Cristal', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Pix', paymentDate: '2026-11-18', situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-11-18', billingMonth: '2026-11', customerName: 'Evellyn', itemsSummary: '1× Argola Cravejada Pequena', warrantyCodes: '', subtotal: 39, couponDiscount: '', shippingCost: 0, totalAmount: 39, paymentMethod: '', paymentDate: '2026-11-18', situacao: 'Pendente', paidAmount: 0, remainingAmount: 39 },
  { saleDate: '2026-11-16', billingMonth: '2026-11', customerName: 'João Victor', itemsSummary: '1× Brinco masculino 7mm', warrantyCodes: '', subtotal: 20, couponDiscount: '', shippingCost: 0, totalAmount: 20, paymentMethod: '', paymentDate: '2026-11-15', situacao: 'Pendente', paidAmount: 0, remainingAmount: 20 },
  { saleDate: '2026-11-15', billingMonth: '2026-11', customerName: 'Duda conveniência', itemsSummary: '1× Pulseira Borboleta Rosa, 1× Embalagem para Presente', warrantyCodes: '', subtotal: 91, couponDiscount: '', shippingCost: 0, totalAmount: 91, paymentMethod: 'Dinheiro', paymentDate: '2026-11-15', situacao: 'Pago', paidAmount: 91, remainingAmount: 0 },
  { saleDate: '2026-11-15', billingMonth: '2026-11', customerName: 'Duda conveniência', itemsSummary: 'Trio azul redondo e ponto de luz cristal', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 5, totalAmount: 50, paymentMethod: 'Dinheiro', paymentDate: '2026-11-15', situacao: 'Pago', paidAmount: 50, remainingAmount: 0 },
  { saleDate: '2026-11-14', billingMonth: '2026-11', customerName: 'Narjara', itemsSummary: '1× Relógio Hublot', warrantyCodes: '', subtotal: 130, couponDiscount: '', shippingCost: 0, totalAmount: 130, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 130 },
  { saleDate: '2026-11-14', billingMonth: '2026-11', customerName: 'Wanelly', itemsSummary: '1× Relógio Casio Quadrado Dourado, 1× Argola circulo cravejada M', warrantyCodes: 'BR6/0', subtotal: 150, couponDiscount: '', shippingCost: 0, totalAmount: 150, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 150 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Diana', itemsSummary: 'Colar nylon ponto de luz - Preto', warrantyCodes: '', subtotal: 35, couponDiscount: '', shippingCost: 0, totalAmount: 35, paymentMethod: 'Pix', paymentDate: '2026-11-14', situacao: 'Pago', paidAmount: 35, remainingAmount: 0 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Ariane', itemsSummary: '1× Relógio Casio Fem Prata', warrantyCodes: '', subtotal: 120, couponDiscount: '', shippingCost: 0, totalAmount: 120, paymentMethod: 'Dinheiro', paymentDate: '2026-11-14', situacao: 'Pago', paidAmount: 120, remainingAmount: 0 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Nailton Posto', itemsSummary: '1× Corr. 3mm grummet 70cm', warrantyCodes: '', subtotal: 190, couponDiscount: '', shippingCost: 0, totalAmount: 190, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Parcial', paidAmount: 80, remainingAmount: 110 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Gustavo', itemsSummary: '1× Relógio G-Shock', warrantyCodes: '', subtotal: 100, couponDiscount: '', shippingCost: 0, totalAmount: 100, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 100 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Fernanda', itemsSummary: '1× Relógio Casio Fem Dourado 2 em 1 (ponteiro e digital)', warrantyCodes: '', subtotal: 130, couponDiscount: '', shippingCost: 0, totalAmount: 130, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 130 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Raí Botafogo', itemsSummary: '1× Relógio Tissot Prata', warrantyCodes: '', subtotal: 150, couponDiscount: '', shippingCost: 0, totalAmount: 150, paymentMethod: 'Pix', paymentDate: '2026-11-13', situacao: 'Pago', paidAmount: 150, remainingAmount: 0 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Solene', itemsSummary: '1× Colar Menino Cravejado', warrantyCodes: '', subtotal: 60, couponDiscount: '', shippingCost: 0, totalAmount: 60, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 60 },
  { saleDate: '2026-11-13', billingMonth: '2026-11', customerName: 'Leila', itemsSummary: '1× Brinco Elegante Azul Cravejado', warrantyCodes: 'BR2/0JJ', subtotal: 37, couponDiscount: '', shippingCost: 0, totalAmount: 37, paymentMethod: 'Dinheiro', paymentDate: '2026-11-14', situacao: 'Pago', paidAmount: 37, remainingAmount: 0 },
  { saleDate: '2026-11-10', billingMonth: '2026-11', customerName: 'Glisi', itemsSummary: '1× Relógio Hilfiger Dourado, 1× Relógio Michael Kors Dourado', warrantyCodes: '', subtotal: 260, couponDiscount: '', shippingCost: 0, totalAmount: 260, paymentMethod: 'Dinheiro', paymentDate: '2026-11-20', situacao: 'Pago', paidAmount: 260, remainingAmount: 0 },
  { saleDate: '2026-11-09', billingMonth: '2026-11', customerName: 'Narjara', itemsSummary: 'Berloque Árvore da vida e Berloque Riviera (rosa) + Colar Menino Cravejado + Embalagem para Presente.', warrantyCodes: '', subtotal: 136, couponDiscount: '', shippingCost: 0, totalAmount: 136, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 136 },
  { saleDate: '2026-11-05', billingMonth: '2026-11', customerName: 'Carlos', itemsSummary: '1× Casio Fem', warrantyCodes: '', subtotal: 110, couponDiscount: '', shippingCost: 0, totalAmount: 110, paymentMethod: '', paymentDate: null, situacao: 'Parcial', paidAmount: 100, remainingAmount: 10 },
  { saleDate: '2026-11-05', billingMonth: '2026-11', customerName: 'Williane Glisi', itemsSummary: 'Brinco 8mm', warrantyCodes: '', subtotal: 25, couponDiscount: '', shippingCost: 0, totalAmount: 25, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 25, remainingAmount: 0 },
  { saleDate: '2026-11-02', billingMonth: '2026-11', customerName: 'Joab trabalho', itemsSummary: '1× Colar coração cravejado, 1× Embalagem para Presente', warrantyCodes: '', subtotal: 86, couponDiscount: '', shippingCost: 7, totalAmount: 93, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 93, remainingAmount: 0 },

  // Outubro (26 vendas, R$ 2.192,00)
  { saleDate: '2026-10-30', billingMonth: '2026-10', customerName: 'Wesllys/ Nego', itemsSummary: '1× Conj. importado coração cravejado, 1× Embalagem para Presente', warrantyCodes: '', subtotal: 116, couponDiscount: '', shippingCost: 0, totalAmount: 116, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 116, remainingAmount: 0 },
  { saleDate: '2026-10-29', billingMonth: '2026-10', customerName: 'Sellena', itemsSummary: 'Limpa prata (Monzi)', warrantyCodes: '', subtotal: 20, couponDiscount: '', shippingCost: 0, totalAmount: 20, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 20, remainingAmount: 0 },
  { saleDate: '2026-10-29', billingMonth: '2026-10', customerName: 'Solene', itemsSummary: '1× Conj. Cordão Baiano choker + Pulseira', warrantyCodes: 'CL.5/0J.J + CL3/0JJ', subtotal: 110, couponDiscount: '', shippingCost: 0, totalAmount: 110, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 110, remainingAmount: 0 },
  { saleDate: '2026-10-26', billingMonth: '2026-10', customerName: 'Narjara', itemsSummary: '1× Brinco Meia Lua, 1× Embalagem para Presente', warrantyCodes: 'BR2/0JJ', subtotal: 41, couponDiscount: '', shippingCost: 0, totalAmount: 41, paymentMethod: '', paymentDate: null, situacao: 'Pendente', paidAmount: 0, remainingAmount: 41 },
  { saleDate: '2026-10-24', billingMonth: '2026-10', customerName: 'Glisi', itemsSummary: '1× Brinco Meia Borboleta, 1× Embalagem para Presente', warrantyCodes: 'BR1/2JJ', subtotal: 40, couponDiscount: '', shippingCost: 0, totalAmount: 40, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 40, remainingAmount: 0 },
  { saleDate: '2026-10-24', billingMonth: '2026-10', customerName: 'Joseane', itemsSummary: 'Brinco Orgânico Quadrado', warrantyCodes: 'BR2/0JJ', subtotal: 35, couponDiscount: '', shippingCost: 0, totalAmount: 35, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 35, remainingAmount: 0 },
  { saleDate: '2026-10-23', billingMonth: '2026-10', customerName: 'Lala', itemsSummary: '1× Argola Vazada click', warrantyCodes: 'BR2/0JJ', subtotal: 35, couponDiscount: '', shippingCost: 0, totalAmount: 35, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 35, remainingAmount: 0 },
  { saleDate: '2026-10-22', billingMonth: '2026-10', customerName: 'Glisi', itemsSummary: '1× Trio de Argolas', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 45, remainingAmount: 0 },
  { saleDate: '2026-10-22', billingMonth: '2026-10', customerName: 'Anderson', itemsSummary: 'Limpa prata', warrantyCodes: '', subtotal: 20, couponDiscount: '', shippingCost: 0, totalAmount: 20, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 20, remainingAmount: 0 },
  { saleDate: '2026-10-20', billingMonth: '2026-10', customerName: 'Carlos', itemsSummary: 'Kit trevo masculino 220 + Conj. Trevo Preto banhado a ouro 60 + Relógio Casio 100', warrantyCodes: 'CL.4/0JJ', subtotal: 380, couponDiscount: '', shippingCost: 0, totalAmount: 380, paymentMethod: '', paymentDate: null, situacao: 'Parcial', paidAmount: 150, remainingAmount: 230 },
  { saleDate: '2026-10-17', billingMonth: '2026-10', customerName: 'Camily', itemsSummary: 'Brinco 8mm prata 925 25', warrantyCodes: '', subtotal: 25, couponDiscount: '', shippingCost: 0, totalAmount: 25, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 25, remainingAmount: 0 },
  { saleDate: '2026-10-14', billingMonth: '2026-10', customerName: 'Maria Eduarda', itemsSummary: 'Relógio Atlantis fem 120 + Argola cravejada G BR3/0JJ 35 + brinco earcuff BR1/0JJ 30', warrantyCodes: 'BR3/0JJ, BR1/0JJ', subtotal: 185, couponDiscount: '', shippingCost: 0, totalAmount: 185, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 185, remainingAmount: 0 },
  { saleDate: '2026-10-10', billingMonth: '2026-10', customerName: 'Claudete', itemsSummary: 'Conjunto coração simples 50 + brinco holográfico 25 + embalagem de presente 6', warrantyCodes: '', subtotal: 81, couponDiscount: '', shippingCost: 0, totalAmount: 81, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 81, remainingAmount: 0 },
  { saleDate: '2026-10-09', billingMonth: '2026-10', customerName: 'Pedrinho', itemsSummary: 'Lacoste 130', warrantyCodes: '', subtotal: 130, couponDiscount: '', shippingCost: 0, totalAmount: 130, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 130, remainingAmount: 0 },
  { saleDate: '2026-10-09', billingMonth: '2026-10', customerName: 'Pedrinho', itemsSummary: 'Relógio Bvlgari 140', warrantyCodes: '', subtotal: 140, couponDiscount: '', shippingCost: 0, totalAmount: 140, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 140, remainingAmount: 0 },
  { saleDate: '2026-10-08', billingMonth: '2026-10', customerName: 'Gabi', itemsSummary: 'Porta joias 22', warrantyCodes: '', subtotal: 22, couponDiscount: '', shippingCost: 0, totalAmount: 22, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 22, remainingAmount: 0 },
  { saleDate: '2026-10-08', billingMonth: '2026-10', customerName: 'Solene', itemsSummary: 'Porta joias 22', warrantyCodes: '', subtotal: 22, couponDiscount: '', shippingCost: 0, totalAmount: 22, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 22, remainingAmount: 0 },
  { saleDate: '2026-10-08', billingMonth: '2026-10', customerName: 'Evellyn', itemsSummary: 'Porta joias verde 22 Total R$ 170', warrantyCodes: '', subtotal: 22, couponDiscount: '', shippingCost: 0, totalAmount: 22, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 22, remainingAmount: 0 },
  { saleDate: '2026-10-05', billingMonth: '2026-10', customerName: 'Fernanda', itemsSummary: 'Colar borboleta cravejada 47 (COD BC3/0JJ)', warrantyCodes: 'CL3/0JJ', subtotal: 47, couponDiscount: '', shippingCost: 0, totalAmount: 47, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 47, remainingAmount: 0 },
  { saleDate: '2026-10-05', billingMonth: '2026-10', customerName: 'Zane Mãe Fer', itemsSummary: 'Brinco Elegante Ondas 37 (COD BR3/0JJ) + Colar Coração Vazado 38 (COD CL2/5JJ) + 6 embalagem', warrantyCodes: 'CL2/5JJ, BR3/0JJ', subtotal: 81, couponDiscount: '', shippingCost: 0, totalAmount: 81, paymentMethod: 'Cartão de crédito', paymentDate: null, situacao: 'Pago', paidAmount: 81, remainingAmount: 0 },
  { saleDate: '2026-10-04', billingMonth: '2026-10', customerName: 'Dudu', itemsSummary: 'Colar nylon ponto de luz cristal + embalagem 40', warrantyCodes: '', subtotal: 40, couponDiscount: '', shippingCost: 0, totalAmount: 40, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 40, remainingAmount: 0 },
  { saleDate: '2026-10-04', billingMonth: '2026-10', customerName: 'Fernanda', itemsSummary: 'Conjunto trio de borboletas 80 TOTAL R$ 105', warrantyCodes: '', subtotal: 80, couponDiscount: '', shippingCost: 0, totalAmount: 80, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 80, remainingAmount: 0 },
  { saleDate: '2026-10-04', billingMonth: '2026-10', customerName: 'Evellyn', itemsSummary: 'Relógio Casio dourado/ prata 110 + colar ponto de luz ouro 38', warrantyCodes: '', subtotal: 148, couponDiscount: '', shippingCost: 0, totalAmount: 148, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 148, remainingAmount: 0 },
  { saleDate: '2026-10-02', billingMonth: '2026-10', customerName: 'Narjara', itemsSummary: 'Argola coração cravejado 25 CL.4/0JJ + Brinco inf. borboleta 25 BR7JJ + Arg. circulo cravejada g 35 BR6/0', warrantyCodes: 'CL.4/0JJ, BR7JJ, BR6/0', subtotal: 85, couponDiscount: '', shippingCost: 0, totalAmount: 85, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 85, remainingAmount: 0 },
  { saleDate: '2026-10-01', billingMonth: '2026-10', customerName: 'Gustavo', itemsSummary: 'Kit trevo cravejado 110 + escapulário menino Jesus 100 + embalagem de presente', warrantyCodes: '', subtotal: 215, couponDiscount: '', shippingCost: 0, totalAmount: 215, paymentMethod: 'Cartão de crédito', paymentDate: null, situacao: 'Pago', paidAmount: 215, remainingAmount: 0 },
  { saleDate: '2026-10-01', billingMonth: '2026-10', customerName: 'Jayane', itemsSummary: 'Trio de brincos prata bolinha (10%)', warrantyCodes: '', subtotal: 27, couponDiscount: '', shippingCost: 0, totalAmount: 27, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 27, remainingAmount: 0 },

  // Setembro (28 vendas, R$ 1.988,00)
  { saleDate: '2026-09-29', billingMonth: '2026-09', customerName: 'Joyce', itemsSummary: 'Pulseira bolinha + embalagem 46', warrantyCodes: '', subtotal: 46, couponDiscount: '', shippingCost: 0, totalAmount: 46, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 46, remainingAmount: 0 },
  { saleDate: '2026-09-28', billingMonth: '2026-09', customerName: 'Sellena', itemsSummary: 'Porta joias Verde 22', warrantyCodes: '', subtotal: 22, couponDiscount: '', shippingCost: 0, totalAmount: 22, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 22, remainingAmount: 0 },
  { saleDate: '2026-09-26', billingMonth: '2026-09', customerName: 'Cíntia', itemsSummary: 'Kit ponto de luz prata + embalagem 60', warrantyCodes: '', subtotal: 60, couponDiscount: '', shippingCost: 0, totalAmount: 60, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 60, remainingAmount: 0 },
  { saleDate: '2026-09-26', billingMonth: '2026-09', customerName: 'Anderson', itemsSummary: 'Relógio Rolex Prata 160', warrantyCodes: '', subtotal: 160, couponDiscount: '', shippingCost: 0, totalAmount: 160, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 160, remainingAmount: 0 },
  { saleDate: '2026-09-23', billingMonth: '2026-09', customerName: 'Joseane', itemsSummary: 'Argola Grande Cravejada preto e branco 45 + embalagem presente 6 = 51', warrantyCodes: 'BR3/0JJ', subtotal: 51, couponDiscount: '', shippingCost: 0, totalAmount: 51, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 51, remainingAmount: 0 },
  { saleDate: '2026-09-23', billingMonth: '2026-09', customerName: 'Kayo Rodrigo', itemsSummary: 'Relógio citizen prata/dourado 160', warrantyCodes: '', subtotal: 160, couponDiscount: '', shippingCost: 0, totalAmount: 160, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 160, remainingAmount: 0 },
  { saleDate: '2026-09-23', billingMonth: '2026-09', customerName: 'Fernanda', itemsSummary: 'Brinco trevo preto G 25', warrantyCodes: '', subtotal: 25, couponDiscount: '', shippingCost: 0, totalAmount: 25, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 25, remainingAmount: 0 },
  { saleDate: '2026-09-23', billingMonth: '2026-09', customerName: 'Taffine', itemsSummary: 'Limpa pratas 20 TOTAL R$ 80', warrantyCodes: '', subtotal: 20, couponDiscount: '', shippingCost: 0, totalAmount: 20, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 20, remainingAmount: 0 },
  { saleDate: '2026-09-23', billingMonth: '2026-09', customerName: 'Narjara', itemsSummary: 'Limpa pratas 20', warrantyCodes: '', subtotal: 20, couponDiscount: '', shippingCost: 0, totalAmount: 20, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 20, remainingAmount: 0 },
  { saleDate: '2026-09-22', billingMonth: '2026-09', customerName: 'Carlos', itemsSummary: 'Relógio HUBLOT cinza R$ 160', warrantyCodes: '', subtotal: 160, couponDiscount: '', shippingCost: 0, totalAmount: 160, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 160, remainingAmount: 0 },
  // Page 5 starts here (Setembro continued)
  { saleDate: '2026-09-22', billingMonth: '2026-09', customerName: 'Taffine', itemsSummary: 'Piercing nariz cravejado 30', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-09-22', billingMonth: '2026-09', customerName: 'Nick', itemsSummary: 'Trio de argolas 45', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 45, remainingAmount: 0 },
  { saleDate: '2026-09-22', billingMonth: '2026-09', customerName: 'Wanelly', itemsSummary: 'Brinco 7mm prata 925 R$ 20 + brinco ponto de luz coração R$ 25 BR7JJ + duas embalagens', warrantyCodes: 'BR7JJ', subtotal: 57, couponDiscount: '', shippingCost: 0, totalAmount: 57, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 57, remainingAmount: 0 },
  { saleDate: '2026-09-17', billingMonth: '2026-09', customerName: 'Williane Glisi', itemsSummary: 'Brinco borboleta 22 cod BR1/0JJ', warrantyCodes: 'BR1/0JJ', subtotal: 22, couponDiscount: '', shippingCost: 0, totalAmount: 22, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 22, remainingAmount: 0 },
  { saleDate: '2026-09-17', billingMonth: '2026-09', customerName: 'Elber', itemsSummary: 'Colar ponto de luz cristal 45 + colar ponto de luz coração 46 + 6 embalagem presenteavel', warrantyCodes: 'CL2/5JJ', subtotal: 97, couponDiscount: '', shippingCost: 0, totalAmount: 97, paymentMethod: 'Cartão de crédito', paymentDate: null, situacao: 'Pago', paidAmount: 97, remainingAmount: 0 },
  { saleDate: '2026-09-17', billingMonth: '2026-09', customerName: 'Taffine', itemsSummary: 'Trio de brincos coração cristal 30', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-09-17', billingMonth: '2026-09', customerName: 'Rayssa Posto', itemsSummary: 'Trio de brincos rosa claro 30', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-09-17', billingMonth: '2026-09', customerName: 'Evellyn', itemsSummary: 'Trio de brincos verde 30', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-09-14', billingMonth: '2026-09', customerName: 'Glisi', itemsSummary: 'Porta joia 22 + limpa pratas 20 + trio preto de brincos 30 + pulseira Baby figa com embalagem 51', warrantyCodes: '', subtotal: 123, couponDiscount: '', shippingCost: 0, totalAmount: 123, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 123, remainingAmount: 0 },
  { saleDate: '2026-09-14', billingMonth: '2026-09', customerName: 'Niel', itemsSummary: 'Pulseira 3mm Grummet 70', warrantyCodes: '', subtotal: 70, couponDiscount: '', shippingCost: 0, totalAmount: 70, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 70, remainingAmount: 0 },
  { saleDate: '2026-09-14', billingMonth: '2026-09', customerName: 'Sellena', itemsSummary: 'Colar menino prata 75', warrantyCodes: '', subtotal: 75, couponDiscount: '', shippingCost: 0, totalAmount: 75, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 75, remainingAmount: 0 },
  { saleDate: '2026-09-11', billingMonth: '2026-09', customerName: 'Gil Posto', itemsSummary: 'Escapulário menino Jesus 100', warrantyCodes: '', subtotal: 100, couponDiscount: '', shippingCost: 0, totalAmount: 100, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 100, remainingAmount: 0 },
  { saleDate: '2026-09-11', billingMonth: '2026-09', customerName: 'Priscila Cléber', itemsSummary: 'Colar menino cravejado ouro CL3/0JJ R$ 60', warrantyCodes: 'CL3/0JJ', subtotal: 60, couponDiscount: '', shippingCost: 0, totalAmount: 60, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 60, remainingAmount: 0 },
  { saleDate: '2026-09-03', billingMonth: '2026-09', customerName: 'João Victor', itemsSummary: 'Brinco masculino 7mm + Brinco masculino 8mm', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 45, remainingAmount: 0 },
  { saleDate: '2026-09-03', billingMonth: '2026-09', customerName: 'Carlos', itemsSummary: 'Kit 2 mm corrente + pulseira 170 (2x de 85)', warrantyCodes: '', subtotal: 170, couponDiscount: '', shippingCost: 0, totalAmount: 170, paymentMethod: '', paymentDate: null, situacao: 'Parcial', paidAmount: 85, remainingAmount: 85 },
  { saleDate: '2026-09-02', billingMonth: '2026-09', customerName: 'Letícia romualdo', itemsSummary: 'Três trios de brincos em prata 925 + frete 10', warrantyCodes: '', subtotal: 100, couponDiscount: '', shippingCost: 0, totalAmount: 100, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 100, remainingAmount: 0 },
  { saleDate: '2026-09-02', billingMonth: '2026-09', customerName: 'Narjara', itemsSummary: 'Conjunto quadrado cravejado 85 (CL4/5JJ) + embalagem 5', warrantyCodes: 'CL4/5JJ', subtotal: 90, couponDiscount: '', shippingCost: 0, totalAmount: 90, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 90, remainingAmount: 0 },
  { saleDate: '2026-09-01', billingMonth: '2026-09', customerName: 'Joab trabalho', itemsSummary: 'Pulseira 4 mm grummet 90', warrantyCodes: '', subtotal: 90, couponDiscount: '', shippingCost: 0, totalAmount: 90, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 90, remainingAmount: 0 },

  // Agosto (37 vendas, R$ 4.929,00 — inclui 26/07/2026 Andrea)
  { saleDate: '2026-08-31', billingMonth: '2026-08', customerName: 'Andrea', itemsSummary: 'Conjunto borboleta 90 + trio de brinco prata 30 + porta joia 22', warrantyCodes: '', subtotal: 142, couponDiscount: '', shippingCost: 0, totalAmount: 142, paymentMethod: '', paymentDate: null, situacao: 'Parcial', paidAmount: 100, remainingAmount: 42 },
  { saleDate: '2026-08-30', billingMonth: '2026-08', customerName: 'Melissa e Vitória', itemsSummary: 'Colar nylon verde claro 35 + colar nylon cristal 35 + 10 entrega', warrantyCodes: '', subtotal: 80, couponDiscount: '', shippingCost: 0, totalAmount: 80, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 80, remainingAmount: 0 },
  { saleDate: '2026-08-29', billingMonth: '2026-08', customerName: 'Luana', itemsSummary: 'Colar nylon olho grego 35 10 entrega', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 45, remainingAmount: 0 },
  { saleDate: '2026-08-28', billingMonth: '2026-08', customerName: 'Taffine', itemsSummary: 'Conjunto ponto de luz branco + embalagem 10', warrantyCodes: '', subtotal: 65, couponDiscount: '', shippingCost: 0, totalAmount: 65, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 65, remainingAmount: 0 },
  { saleDate: '2026-08-26', billingMonth: '2026-08', customerName: 'Diana', itemsSummary: 'Relógio G-Shock 110', warrantyCodes: '', subtotal: 110, couponDiscount: '', shippingCost: 0, totalAmount: 110, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 110, remainingAmount: 0 },
  { saleDate: '2026-08-26', billingMonth: '2026-08', customerName: 'Eudes', itemsSummary: 'Relógio Atlantis 120', warrantyCodes: '', subtotal: 120, couponDiscount: '', shippingCost: 0, totalAmount: 120, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 120, remainingAmount: 0 },
  { saleDate: '2026-08-26', billingMonth: '2026-08', customerName: 'Evellyn', itemsSummary: 'Argolas coração P 25 + tornozeleira aço 30', warrantyCodes: '', subtotal: 55, couponDiscount: '', shippingCost: 0, totalAmount: 55, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 55, remainingAmount: 0 },
  { saleDate: '2026-08-26', billingMonth: '2026-08', customerName: 'Milly', itemsSummary: 'Kit importado coração + kit borboleta + tornozeleira olho grego', warrantyCodes: '', subtotal: 205, couponDiscount: '', shippingCost: 0, totalAmount: 205, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 205, remainingAmount: 0 },
  { saleDate: '2026-08-24', billingMonth: '2026-08', customerName: 'Taffine', itemsSummary: 'Trio de argolas 45 + argola de ouro 35', warrantyCodes: '', subtotal: 80, couponDiscount: '', shippingCost: 0, totalAmount: 80, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 80, remainingAmount: 0 },
  { saleDate: '2026-08-22', billingMonth: '2026-08', customerName: 'Fernanda', itemsSummary: 'Conjunto de laço cravejado 85', warrantyCodes: '', subtotal: 85, couponDiscount: '', shippingCost: 0, totalAmount: 85, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 85, remainingAmount: 0 },
  { saleDate: '2026-08-22', billingMonth: '2026-08', customerName: 'Narjara', itemsSummary: 'Trio de argolas cravejado Ouro 65', warrantyCodes: '', subtotal: 65, couponDiscount: '', shippingCost: 0, totalAmount: 65, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 65, remainingAmount: 0 },
  { saleDate: '2026-08-20', billingMonth: '2026-08', customerName: 'Joseane', itemsSummary: 'Argola banhada a ouro gota (deve 65)', warrantyCodes: '', subtotal: 35, couponDiscount: '', shippingCost: 0, totalAmount: 35, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 35, remainingAmount: 0 },
  { saleDate: '2026-08-20', billingMonth: '2026-08', customerName: 'Rayssa Posto', itemsSummary: 'Conjunto banhado a ouro flor 85', warrantyCodes: '', subtotal: 85, couponDiscount: '', shippingCost: 0, totalAmount: 85, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 85, remainingAmount: 0 },
  { saleDate: '2026-08-20', billingMonth: '2026-08', customerName: 'Kayo Rodrigo', itemsSummary: 'Relógio Cássio 116 (18,20 falta)', warrantyCodes: '', subtotal: 116, couponDiscount: '', shippingCost: 0, totalAmount: 116, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 116, remainingAmount: 0 },
  { saleDate: '2026-08-14', billingMonth: '2026-08', customerName: 'Taffine', itemsSummary: 'Kit elo coração R$ 90', warrantyCodes: '', subtotal: 90, couponDiscount: '', shippingCost: 0, totalAmount: 90, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 90, remainingAmount: 0 },
  { saleDate: '2026-08-14', billingMonth: '2026-08', customerName: 'Débora', itemsSummary: 'Brincos coração P 25 + piercing de nariz cravejado 25', warrantyCodes: '', subtotal: 50, couponDiscount: '', shippingCost: 0, totalAmount: 50, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 50, remainingAmount: 0 },
  { saleDate: '2026-08-13', billingMonth: '2026-08', customerName: 'Narjara', itemsSummary: 'Berloque nossa senhora 35', warrantyCodes: '', subtotal: 35, couponDiscount: '', shippingCost: 0, totalAmount: 35, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 35, remainingAmount: 0 },
  { saleDate: '2026-08-13', billingMonth: '2026-08', customerName: 'Fernanda', itemsSummary: 'Kit trevo de luxo 170', warrantyCodes: '', subtotal: 170, couponDiscount: '', shippingCost: 0, totalAmount: 170, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 170, remainingAmount: 0 },
  { saleDate: '2026-08-13', billingMonth: '2026-08', customerName: 'Milly', itemsSummary: 'Colar inicial 70 + kit trevo de luxo R$ 170 + 10 entrega', warrantyCodes: '', subtotal: 250, couponDiscount: '', shippingCost: 0, totalAmount: 250, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 250, remainingAmount: 0 },
  { saleDate: '2026-08-13', billingMonth: '2026-08', customerName: 'Tia gracinha', itemsSummary: 'Kit argola de prata + colar tiffany', warrantyCodes: '', subtotal: 100, couponDiscount: '', shippingCost: 0, totalAmount: 100, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 100, remainingAmount: 0 },
  { saleDate: '2026-08-08', billingMonth: '2026-08', customerName: 'Ariane', itemsSummary: 'Kit 2mm grummet corrente + pulseira 170 + 10 embalagem', warrantyCodes: '', subtotal: 180, couponDiscount: '', shippingCost: 0, totalAmount: 180, paymentMethod: 'Cartão de crédito', paymentDate: null, situacao: 'Pago', paidAmount: 180, remainingAmount: 0 },
  { saleDate: '2026-08-08', billingMonth: '2026-08', customerName: 'Gabi', itemsSummary: 'Corrente banhada ouro 70cm 120 (COD CL.6/0JJ)', warrantyCodes: 'CL.6/0JJ', subtotal: 120, couponDiscount: '', shippingCost: 0, totalAmount: 120, paymentMethod: '', paymentDate: null, situacao: 'Pago', paidAmount: 120, remainingAmount: 0 },
  { saleDate: '2026-08-08', billingMonth: '2026-08', customerName: 'Joseane', itemsSummary: 'Pulseira 4mm 90 + corrente 60 cm banhada com pingente cruz 140 (COD CL7/0JJ) + argola ondulada (COD BR1/2JJ) R$ 35', warrantyCodes: 'CL7/0JJ, BR1/2JJ', subtotal: 265, couponDiscount: '', shippingCost: 0, totalAmount: 265, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 265, remainingAmount: 0 },
  { saleDate: '2026-08-07', billingMonth: '2026-08', customerName: 'Cíntia', itemsSummary: 'Brinco borboleta 30', warrantyCodes: '', subtotal: 30, couponDiscount: '', shippingCost: 0, totalAmount: 30, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 30, remainingAmount: 0 },
  { saleDate: '2026-08-07', billingMonth: '2026-08', customerName: 'Gustavo', itemsSummary: 'Corrente banhada 120 (COD CL.6/0JJ) + trio de brinco 30', warrantyCodes: 'CL.6/0JJ', subtotal: 150, couponDiscount: '', shippingCost: 0, totalAmount: 150, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 150, remainingAmount: 0 },
  { saleDate: '2026-08-07', billingMonth: '2026-08', customerName: 'Priscila', itemsSummary: 'Relógio Bvlgari 140 + Relógio Hilfiger R$ 120', warrantyCodes: '', subtotal: 260, couponDiscount: '', shippingCost: 0, totalAmount: 260, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 260, remainingAmount: 0 },
  { saleDate: '2026-08-07', billingMonth: '2026-08', customerName: 'Kaio de Cíntia', itemsSummary: 'Pulseira riviera 100 + conjunto de luxo rosa 110 + embalagem 10', warrantyCodes: '', subtotal: 220, couponDiscount: '', shippingCost: 0, totalAmount: 220, paymentMethod: 'Cartão de crédito', paymentDate: null, situacao: 'Pago', paidAmount: 220, remainingAmount: 0 },
  { saleDate: '2026-08-07', billingMonth: '2026-08', customerName: 'Milena', itemsSummary: 'Kit trevo importado 170 + trio preto 30 + colar laminado 75', warrantyCodes: '', subtotal: 275, couponDiscount: '', shippingCost: 0, totalAmount: 275, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 275, remainingAmount: 0 },
  { saleDate: '2026-08-06', billingMonth: '2026-08', customerName: 'Marcos', itemsSummary: 'Relógio Tissot R$ 130', warrantyCodes: '', subtotal: 130, couponDiscount: '', shippingCost: 0, totalAmount: 130, paymentMethod: 'Pix', paymentDate: '2026-08-25', situacao: 'Pago', paidAmount: 130, remainingAmount: 0 },
  { saleDate: '2026-08-06', billingMonth: '2026-08', customerName: 'Fernanda', itemsSummary: 'Pulseira 4mm 90 + caixa de veludo 10 (R$ 19 compra anterior)', warrantyCodes: '', subtotal: 119, couponDiscount: '', shippingCost: 0, totalAmount: 119, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 119, remainingAmount: 0 },
  { saleDate: '2026-08-06', billingMonth: '2026-08', customerName: 'Wellington', itemsSummary: 'Relógio Bvlgari R$ 140', warrantyCodes: '', subtotal: 140, couponDiscount: '', shippingCost: 0, totalAmount: 140, paymentMethod: 'Pix', paymentDate: '2026-08-06', situacao: 'Pago', paidAmount: 140, remainingAmount: 0 },
  { saleDate: '2026-08-06', billingMonth: '2026-08', customerName: 'Kayo Rodrigo', itemsSummary: 'Relógio Cássio R$ 110 + Piercing R$20 + Porta joia preto 22', warrantyCodes: '', subtotal: 152, couponDiscount: '', shippingCost: 0, totalAmount: 152, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 152, remainingAmount: 0 },
  { saleDate: '2026-08-06', billingMonth: '2026-08', customerName: 'Glisi', itemsSummary: 'Relógio Citizen R$ 150 (R$ 105 compra anterior) falta 100', warrantyCodes: '', subtotal: 255, couponDiscount: '', shippingCost: 0, totalAmount: 255, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 255, remainingAmount: 0 },
  { saleDate: '2026-08-05', billingMonth: '2026-08', customerName: 'Evellyn', itemsSummary: 'Relógio Atlantis dourado 120 + pulseira 4mm 80 + colar letra 70', warrantyCodes: '', subtotal: 270, couponDiscount: '', shippingCost: 0, totalAmount: 270, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 270, remainingAmount: 0 },
  { saleDate: '2026-08-04', billingMonth: '2026-08', customerName: 'Gleicinho', itemsSummary: 'Brinco mas. 8mm R$ 25 + 7mm R$ 20', warrantyCodes: '', subtotal: 45, couponDiscount: '', shippingCost: 0, totalAmount: 45, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 45, remainingAmount: 0 },
  { saleDate: '2026-08-04', billingMonth: '2026-08', customerName: 'Milly', itemsSummary: 'Pulseira riviera cristal R$ 100', warrantyCodes: '', subtotal: 100, couponDiscount: '', shippingCost: 0, totalAmount: 100, paymentMethod: 'Dinheiro', paymentDate: null, situacao: 'Pago', paidAmount: 100, remainingAmount: 0 },
  { saleDate: '2026-07-26', billingMonth: '2026-08', customerName: 'Andrea', itemsSummary: 'Conj. preto 55 + Puls. baby 45 + piercing hélix 20 + duo lua 20 + Argola 25 + dois colares ponto de luz 70', warrantyCodes: '', subtotal: 235, couponDiscount: '', shippingCost: 0, totalAmount: 235, paymentMethod: 'Pix', paymentDate: null, situacao: 'Pago', paidAmount: 235, remainingAmount: 0 },
];

// Monthly estimated profit targets from PDF Page 1
export const PDF_MONTHLY_ESTIMATED_PROFIT: Record<string, { label: string; profit: number }> = {
  '2026-08': { label: 'Agosto', profit: 1791.88 },
  '2026-09': { label: 'Setembro', profit: 757.65 },
  '2026-10': { label: 'Outubro', profit: 639.42 },
  '2026-11': { label: 'Novembro', profit: 624.28 },
};

// Page 3 Parcelas a pagar por mês
export const PDF_MONTHLY_INSTALLMENTS = [
  { month: '2026-09', label: 'Set/26', amount: 601.27 },
  { month: '2026-10', label: 'Out/26', amount: 672.82 },
  { month: '2026-11', label: 'Nov/26', amount: 593.34 },
  { month: '2026-12', label: 'Dez/26', amount: 502.28 },
  { month: '2027-01', label: 'Jan/27', amount: 113.59 },
  { month: '2027-02', label: 'Fev/27', amount: 59.55 },
  { month: '2027-03', label: 'Mar/27', amount: 59.55 },
];

export interface PdfInvestmentRow {
  investmentDate: string;
  supplier: string;
  description: string;
  totalAmount: number;
  paymentInfo: string;
  installmentsCount: number;
  installmentAmount: number;
  installmentsPeriod: string;
  startMonth: string;
  endMonth: string;
}

export const PDF_INVESTMENTS: PdfInvestmentRow[] = [
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Saco organza 50 umd', totalAmount: 33.49, paymentInfo: 'Crédito 2x R$ 33,49', installmentsCount: 2, installmentAmount: 16.75, installmentsPeriod: 'Dez/26 a Jan/27', startMonth: '2026-12', endMonth: '2027-01' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Luvas pretas', totalAmount: 27.03, paymentInfo: 'Crédito 1x R$ 27,03', installmentsCount: 1, installmentAmount: 27.03, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Luvas pretas', totalAmount: 27.03, paymentInfo: 'Crédito 2x R$ 27,03', installmentsCount: 2, installmentAmount: 13.52, installmentsPeriod: 'Dez/26 a Jan/27', startMonth: '2026-12', endMonth: '2027-01' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Tag feliz natal vermelha', totalAmount: 22.56, paymentInfo: 'Crédito 1x R$ 22,56', installmentsCount: 1, installmentAmount: 22.56, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Saco de joias', totalAmount: 17.42, paymentInfo: 'Crédito 1x R$ 17,42', installmentsCount: 1, installmentAmount: 17.42, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Xuxinhas de cabelo', totalAmount: 24.32, paymentInfo: 'Crédito 2x R$ 24,32', installmentsCount: 2, installmentAmount: 12.16, installmentsPeriod: 'Dez/26 a Jan/27', startMonth: '2026-12', endMonth: '2027-01' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Gloss 20 und', totalAmount: 62.13, paymentInfo: 'Crédito 1x R$ 62,13', installmentsCount: 1, installmentAmount: 62.13, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Fita de cetim', totalAmount: 23.21, paymentInfo: 'Crédito 2x R$ 23,21', installmentsCount: 2, installmentAmount: 11.61, installmentsPeriod: 'Dez/26 a Jan/27', startMonth: '2026-12', endMonth: '2027-01' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Tag douradas', totalAmount: 18.32, paymentInfo: 'Crédito 1x R$ 18,32', installmentsCount: 1, installmentAmount: 18.32, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Chaveiro abridor', totalAmount: 32.64, paymentInfo: 'Crédito 1x R$ 32,64', installmentsCount: 1, installmentAmount: 32.64, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-11', supplier: 'Shopee', description: 'Porta cartão preta', totalAmount: 18.98, paymentInfo: 'Crédito 1x R$ 18,98', installmentsCount: 1, installmentAmount: 18.98, installmentsPeriod: 'Dez/26', startMonth: '2026-12', endMonth: '2026-12' },
  { investmentDate: '2026-11-07', supplier: 'NT Pratas', description: 'NT PRATAS', totalAmount: 900.0, paymentInfo: 'À vista', installmentsCount: 1, installmentAmount: 900, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-11-07', supplier: 'Rafa Relógios', description: 'Relógios', totalAmount: 1200.0, paymentInfo: 'Pix R$ 1.200,00', installmentsCount: 1, installmentAmount: 1200, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-10-09', supplier: 'Embalagens e material', description: 'Sacola preta 15x14x5', totalAmount: 39.26, paymentInfo: '', installmentsCount: 1, installmentAmount: 39.26, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-10-09', supplier: 'Embalagens e material', description: '2 porta relógios', totalAmount: 74.2, paymentInfo: '', installmentsCount: 1, installmentAmount: 74.2, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-10-09', supplier: 'Embalagens e material', description: 'Embalagens plásticas', totalAmount: 34.2, paymentInfo: '', installmentsCount: 1, installmentAmount: 34.2, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-10-09', supplier: 'Embalagens e material', description: '2 caixa de fini', totalAmount: 17.84, paymentInfo: '', installmentsCount: 1, installmentAmount: 17.84, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-10-09', supplier: 'Embalagens e material', description: 'Kit 10 monzi', totalAmount: 79.63, paymentInfo: '', installmentsCount: 1, installmentAmount: 79.63, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-09-08', supplier: 'Rafa Belly', description: 'Raffa Belly', totalAmount: 1052.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 1052, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-09-08', supplier: 'NT Pratas', description: 'NT Prata', totalAmount: 1310.27, paymentInfo: '', installmentsCount: 1, installmentAmount: 1310.27, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-09-02', supplier: 'Maquininha', description: 'Maquininha modopag 6x de R$ 59,55', totalAmount: 357.3, paymentInfo: 'Crédito 6x R$ 59,55', installmentsCount: 6, installmentAmount: 59.55, installmentsPeriod: 'Out/26 a Mar/27', startMonth: '2026-10', endMonth: '2027-03' },
  { investmentDate: '2026-08-24', supplier: 'Outros', description: 'Ring ligth', totalAmount: 46.97, paymentInfo: '', installmentsCount: 1, installmentAmount: 46.97, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-13', supplier: 'NT Pratas', description: 'NT Pratas 1.386,33', totalAmount: 1386.33, paymentInfo: '', installmentsCount: 1, installmentAmount: 1386.33, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-11', supplier: 'Outros', description: 'Tripé bastão', totalAmount: 30.99, paymentInfo: '', installmentsCount: 1, installmentAmount: 30.99, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Panfletos 7x10cm 1000 UND', totalAmount: 61.74, paymentInfo: '', installmentsCount: 1, installmentAmount: 61.74, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Bandeja expositora e aneleira de medir anel', totalAmount: 60.22, paymentInfo: '', installmentsCount: 1, installmentAmount: 60.22, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Sacola de Papel Presente 15x15x6', totalAmount: 35.4, paymentInfo: '', installmentsCount: 1, installmentAmount: 35.4, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Sacola de Papel Presente 26x16x6 20 UND', totalAmount: 43.1, paymentInfo: '', installmentsCount: 1, installmentAmount: 43.1, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Adesivos 6x6 logo 200 UND', totalAmount: 37.76, paymentInfo: '', installmentsCount: 1, installmentAmount: 37.76, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-09', supplier: 'Embalagens e material', description: 'Kit flanela mágica 8x8', totalAmount: 41.01, paymentInfo: '', installmentsCount: 1, installmentAmount: 41.01, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Embalagens e Adesivos', totalAmount: 100.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 100, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Caixa de Joias 6x6cm Pequena', totalAmount: 32.87, paymentInfo: '', installmentsCount: 1, installmentAmount: 32.87, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Caixa de Joias 8x12cm Grande', totalAmount: 94.65, paymentInfo: '', installmentsCount: 1, installmentAmount: 94.65, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Porta-joias', totalAmount: 72.56, paymentInfo: '', installmentsCount: 1, installmentAmount: 72.56, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Tags Personalizadas', totalAmount: 106.97, paymentInfo: '', installmentsCount: 1, installmentAmount: 106.97, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Sacolas Plasticas 15x20cm', totalAmount: 60.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 60, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Sacolas Plasticas 20x30cm', totalAmount: 60.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 60, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Fita de cetim personalizada 5m', totalAmount: 14.17, paymentInfo: '', installmentsCount: 1, installmentAmount: 14.17, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Cartões de Visita 9x5cm 1000 UND', totalAmount: 70.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 70, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Embalagens e material', description: 'Cartões de Agradecimento 9x10cm 1000 UND', totalAmount: 140.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 140, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'NT Pratas', description: 'Joias NT Pratas', totalAmount: 532.81, paymentInfo: '', installmentsCount: 1, installmentAmount: 532.81, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Rafa Belly', description: 'Rafa Belly', totalAmount: 593.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 593, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-06', supplier: 'Relógios (John)', description: 'Relógios jhon (6 und CX de relógio R$ 36)', totalAmount: 420.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 420, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-04', supplier: 'NT Pratas', description: 'Joias NT Pratas', totalAmount: 965.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 965, installmentsPeriod: '', startMonth: '', endMonth: '' },
  { investmentDate: '2026-08-04', supplier: 'Relógios (John)', description: 'Relógios jhon (7 und CX de relógio R$ 42)', totalAmount: 650.0, paymentInfo: '', installmentsCount: 1, installmentAmount: 650, installmentsPeriod: '', startMonth: '', endMonth: '' },
];

export const PDF_CASH_SAIDAS = [
  { dueDate: '2026-11-19', description: 'Gasolina - ida ao recife', paymentMethod: '', amount: 40, category: 'Transporte / Deslocamento' },
  { dueDate: '2026-11-15', description: 'Troco para R$100', paymentMethod: '', amount: 9, category: 'Caixa / Troco' },
  { dueDate: '2026-11-14', description: 'Troco para R$50', paymentMethod: '', amount: 13, category: 'Caixa / Troco' },
];

interface SupabaseRawProduct {
  id: string;
  name: string;
  category_name: string;
  price: number | string;
  installments?: string | null;
  video_url?: string | null;
  description?: string | null;
  in_stock?: boolean | null;
  product_images?: Array<{ image_url: string; display_order: number; is_cover?: boolean }>;
}

const SUPABASE_REST_URL = 'https://mtgthmajyipmyufvnjag.supabase.co/rest/v1';
const SUPABASE_REST_KEY = 'sb_publishable_mfyL4T2qtgt3TQKo2P51yQ_g-s3SfIE';

function resolveSupabaseRestKey(explicitKey?: string): string {
  return (explicitKey || '').trim() || SUPABASE_REST_KEY;
}

export interface SupabaseStockUpdateInput {
  sku?: string | null;
  name?: string | null;
  inCatalog?: boolean;
  stockQty: number;
}

function normalizeProductNameKey(name: string | null | undefined): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export async function syncProductsStockToSupabase(
  updates: SupabaseStockUpdateInput[],
  supabaseApiKey?: string
): Promise<{ updated: number; skipped: number }> {
  if (!Array.isArray(updates) || updates.length === 0) {
    return { updated: 0, skipped: 0 };
  }

  const key = resolveSupabaseRestKey(supabaseApiKey);
  const deduped = new Map<string, SupabaseStockUpdateInput>();
  for (const item of updates) {
    const skuKey = (item.sku || '').trim();
    const mapKey = skuKey || normalizeProductNameKey(item.name);
    if (!mapKey) continue;
    deduped.set(mapKey, item);
  }

  const items = Array.from(deduped.values());
  const needsNameLookup = items.some(
    (it) => !(it.sku || '').trim().startsWith('prod-') && Boolean(it.inCatalog)
  );

  let sbIdByName: Map<string, string> | null = null;
  if (needsNameLookup) {
    const sbAll = await fetchAllSupabaseProductsServer();
    sbIdByName = new Map();
    for (const sb of sbAll) {
      const norm = normalizeProductNameKey(sb.name);
      if (norm && !sbIdByName.has(norm)) {
        sbIdByName.set(norm, sb.id);
      }
    }
  }

  let updated = 0;
  let skipped = 0;

  for (const item of items) {
    const sku = (item.sku || '').trim();
    let targetId = sku.startsWith('prod-') ? sku : '';
    if (!targetId && item.inCatalog && sbIdByName) {
      targetId = sbIdByName.get(normalizeProductNameKey(item.name)) || '';
    }
    if (!targetId) {
      skipped += 1;
      continue;
    }

    const inStock = Number(item.stockQty || 0) > 0;
    try {
      const resp = await fetch(
        `${SUPABASE_REST_URL}/products?id=eq.${encodeURIComponent(targetId)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            in_stock: inStock,
            updated_at: new Date().toISOString(),
          }),
        }
      );
      if (resp.ok) {
        updated += 1;
      } else {
        const errText = await resp.text().catch(() => '');
        console.warn(
          `[SyncSupabase] PATCH in_stock=${inStock} falhou para ${targetId} (${resp.status}): ${errText}`
        );
        skipped += 1;
      }
    } catch (err) {
      console.warn(`[SyncSupabase] Erro ao atualizar in_stock para ${targetId}:`, err);
      skipped += 1;
    }
  }

  return { updated, skipped };
}

export async function importMissingSupabaseProducts(
  supabaseApiKey?: string
): Promise<{ imported: number; pushedOutOfStock: number }> {
  const sbProducts = await fetchAllSupabaseProductsServer();
  if (sbProducts.length === 0) {
    return { imported: 0, pushedOutOfStock: 0 };
  }

  const existingRows = await db
    .select({
      sku: products.sku,
      stockQty: products.stockQty,
      inCatalog: products.inCatalog,
    })
    .from(products);

  const existingBySku = new Map(existingRows.map((r) => [r.sku, r]));
  const pdfByName = new Map(
    PDF_STOCK_ROWS.map((row) => [row.name.trim().toLowerCase(), row])
  );

  let imported = 0;
  const toMarkOutInSupabase: SupabaseStockUpdateInput[] = [];

  for (const sb of sbProducts) {
    const existing = existingBySku.get(sb.id);
    if (existing) {
      if (existing.stockQty <= 0 && sb.in_stock !== false) {
        toMarkOutInSupabase.push({
          sku: sb.id,
          name: sb.name,
          inCatalog: true,
          stockQty: 0,
        });
      }
      continue;
    }

    const mappedPdfName = SUPABASE_TO_PDF_NAME[sb.id];
    const pdfMatch =
      (mappedPdfName ? pdfByName.get(mappedPdfName.trim().toLowerCase()) : undefined) ||
      pdfByName.get(sb.name.trim().toLowerCase());

    const sortedImgs = [...(sb.product_images || [])].sort(
      (a, b) => a.display_order - b.display_order
    );
    const coverImg =
      sortedImgs.find((i) => i.is_cover)?.image_url ||
      sortedImgs[0]?.image_url ||
      '/src/assets/images/product_prata_925_1795140075389.jpg';
    const extraImgs = sortedImgs.map((i) => i.image_url).filter(Boolean);

    const salePrice = Number(sb.price || pdfMatch?.salePrice || 0);
    const costPrice = pdfMatch ? pdfMatch.costPrice : Number((salePrice * 0.45).toFixed(2));
    const suggestedPrice = pdfMatch ? pdfMatch.suggestedPrice : salePrice;
    const unitProfit = pdfMatch
      ? pdfMatch.unitProfit
      : Number((salePrice - costPrice).toFixed(2));
    const stockQty = sb.in_stock !== false ? 1 : 0;

    const [inserted] = await db
      .insert(products)
      .values({
        sku: sb.id,
        name: sb.name.trim(),
        description: (sb.description || '').trim(),
        category: sb.category_name.trim(),
        stockCategory: pdfMatch ? pdfMatch.stockCategory : sb.category_name.trim(),
        warrantyCode: pdfMatch ? pdfMatch.warrantyCode : '',
        imageUrl: coverImg,
        extraImages: JSON.stringify(extraImgs),
        videoUrl: sb.video_url || '',
        installmentsText: sb.installments || '',
        costPrice: costPrice.toFixed(2),
        suggestedPrice: suggestedPrice.toFixed(2),
        salePrice: salePrice.toFixed(2),
        unitProfit: unitProfit.toFixed(2),
        purchasedQty: stockQty,
        soldQty: 0,
        stockQty,
        minStock: 1,
        inCatalog: true,
        active: stockQty > 0,
      })
      .onConflictDoNothing()
      .returning();

    if (inserted) {
      imported += 1;
      if (stockQty > 0) {
        await db.insert(stockMovements).values({
          productId: inserted.id,
          productName: inserted.name,
          type: 'entrada',
          quantity: stockQty,
          previousStock: 0,
          newStock: stockQty,
          reason: 'Importação automática de novo item da Vitrine Supabase',
          createdByEmail: 'sistema@whstore.com.br',
        });
      }
    }
  }

  let pushedOutOfStock = 0;
  if (toMarkOutInSupabase.length > 0) {
    const syncRes = await syncProductsStockToSupabase(toMarkOutInSupabase, supabaseApiKey);
    pushedOutOfStock = syncRes.updated;
  }

  return { imported, pushedOutOfStock };
}

export async function fetchAllSupabaseProductsServer(): Promise<SupabaseRawProduct[]> {
  try {
    const resp = await fetch(
      `${SUPABASE_REST_URL}/products?select=id,name,category_name,price,installments,video_url,description,in_stock,product_images(image_url,display_order,is_cover)&order=category_name.asc,name.asc`,
      {
        headers: {
          apikey: SUPABASE_REST_KEY,
          Authorization: `Bearer ${SUPABASE_REST_KEY}`,
        },
      }
    );
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('[SyncSupabase] Falha ao buscar produtos do catálogo Supabase:', err);
    return [];
  }
}

function slugSku(name: string, index: number): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()
    .slice(0, 18);
  return `PDF-${String(index + 1).padStart(3, '0')}-${normalized}`;
}

export async function syncCatalogAndPdfProducts(supabaseApiKey?: string): Promise<{
  catalogSynced: number;
  pdfOnlySynced: number;
  totalProducts: number;
  supabaseOutOfStockSynced: number;
}> {
  const sbProducts = await fetchAllSupabaseProductsServer();
  const pdfByName = new Map(
    PDF_STOCK_ROWS.map((row) => [row.name.trim().toLowerCase(), row])
  );
  const matchedPdfNames = new Set<string>();
  const outOfStockUpdatesForSupabase: SupabaseStockUpdateInput[] = [];

  // Remove old placeholder products if unreferenced
  const oldPlaceholderSkus = [
    'WH-P925-001',
    'WH-P925-002',
    'WH-P925-003',
    'WH-O18K-001',
    'WH-O18K-002',
    'WH-REL-001',
  ];
  await db.delete(products).where(inArray(products.sku, oldPlaceholderSkus));

  let catalogSynced = 0;

  const nylonSkus = new Set([
    'prod-1794350330362',
    'prod-1794350461234',
    'prod-1794350139053',
    'prod-1794350022758',
    'prod-1794349725545',
  ]);
  const trioSkus = new Set([
    'prod-1794352447342',
    'prod-1794352340334',
    'prod-1794434365291',
    'prod-1794352149435',
    'prod-1794352297332',
    'prod-1794352488773',
    'prod-1794352619221',
  ]);

  for (const sb of sbProducts) {
    const isNylon = nylonSkus.has(sb.id);
    const isTrio = trioSkus.has(sb.id);
    const mappedPdfName = SUPABASE_TO_PDF_NAME[sb.id];
    const pdfMatch =
      (isNylon ? pdfByName.get('colar nylon ponto de luz') : undefined) ||
      (isTrio ? pdfByName.get('trios comuns') : undefined) ||
      (mappedPdfName ? pdfByName.get(mappedPdfName.trim().toLowerCase()) : undefined) ||
      pdfByName.get(sb.name.trim().toLowerCase());

    if (pdfMatch) {
      matchedPdfNames.add(pdfMatch.name.trim().toLowerCase());
    }

    const sortedImgs = [...(sb.product_images || [])].sort(
      (a, b) => a.display_order - b.display_order
    );
    const coverImg =
      sortedImgs.find((i) => i.is_cover)?.image_url ||
      sortedImgs[0]?.image_url ||
      '/src/assets/images/product_prata_925_1795140075389.jpg';
    const extraImgs = sortedImgs.map((i) => i.image_url).filter(Boolean);

    const salePrice = Number(sb.price || pdfMatch?.salePrice || 0);
    const isBundle = sb.id === 'prod-1793299905207'; // Conjunto Riviera (Colar + Pulseira já contabilizados)
    const costPrice = isBundle
      ? 0
      : pdfMatch
        ? pdfMatch.costPrice
        : Number((salePrice * 0.45).toFixed(2));
    const suggestedPrice = pdfMatch ? pdfMatch.suggestedPrice : salePrice;
    const unitProfit = pdfMatch
      ? pdfMatch.unitProfit
      : Number((salePrice - costPrice).toFixed(2));

    let stockQty = pdfMatch ? pdfMatch.stockQty : sb.in_stock !== false ? 1 : 0;
    let purchasedQty = pdfMatch ? pdfMatch.purchasedQty : sb.in_stock !== false ? 1 : 0;
    let soldQty = pdfMatch ? pdfMatch.soldQty : 0;

    if (isNylon) {
      stockQty = sb.in_stock !== false ? 1 : 0;
      purchasedQty = sb.id === 'prod-1794350461234' ? 2 : 1;
      soldQty = sb.id === 'prod-1794350461234' ? 2 : 0;
    } else if (isTrio) {
      stockQty = sb.in_stock !== false ? 1 : 0;
      purchasedQty = 1;
      soldQty = sb.in_stock !== false ? 0 : 1;
    }

    const stockCategory = pdfMatch ? pdfMatch.stockCategory : sb.category_name;
    const warrantyCode = pdfMatch ? pdfMatch.warrantyCode : '';

    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.sku, sb.id))
      .limit(1);

    if (existing) {
      const shouldPushOutOfStock = existing.stockQty <= 0 && sb.in_stock !== false;
      if (shouldPushOutOfStock) {
        outOfStockUpdatesForSupabase.push({
          sku: sb.id,
          name: sb.name,
          inCatalog: true,
          stockQty: 0,
        });
      }

      await db
        .update(products)
        .set({
          name: sb.name.trim(),
          description: (sb.description || existing.description || '').trim(),
          category: sb.category_name.trim(),
          stockCategory: existing.stockCategory || stockCategory,
          warrantyCode: existing.warrantyCode || warrantyCode,
          imageUrl: coverImg,
          extraImages: JSON.stringify(extraImgs),
          videoUrl: sb.video_url || '',
          installmentsText: sb.installments || '',
          salePrice: salePrice.toFixed(2),
          costPrice: (Number(existing.costPrice) > 0 ? Number(existing.costPrice) : costPrice).toFixed(2),
          suggestedPrice: suggestedPrice.toFixed(2),
          unitProfit: unitProfit.toFixed(2),
          inCatalog: true,
          active: existing.stockQty > 0 && sb.in_stock !== false,
          updatedAt: new Date(),
        })
        .where(eq(products.id, existing.id));
    } else {
      const [inserted] = await db
        .insert(products)
        .values({
          sku: sb.id,
          name: sb.name.trim(),
          description: (sb.description || '').trim(),
          category: sb.category_name.trim(),
          stockCategory,
          warrantyCode,
          imageUrl: coverImg,
          extraImages: JSON.stringify(extraImgs),
          videoUrl: sb.video_url || '',
          installmentsText: sb.installments || '',
          costPrice: costPrice.toFixed(2),
          suggestedPrice: suggestedPrice.toFixed(2),
          salePrice: salePrice.toFixed(2),
          unitProfit: unitProfit.toFixed(2),
          purchasedQty,
          soldQty,
          stockQty,
          minStock: 1,
          inCatalog: true,
          active: sb.in_stock !== false,
        })
        .returning();

      if (inserted && stockQty > 0) {
        await db.insert(stockMovements).values({
          productId: inserted.id,
          productName: inserted.name,
          type: 'entrada',
          quantity: stockQty,
          previousStock: 0,
          newStock: stockQty,
          reason: pdfMatch
            ? 'Importação inicial (Catálogo + Estoque PDF)'
            : 'Sincronização automática do Catálogo Supabase',
          createdByEmail: 'sistema@whstore.com.br',
        });
      }
    }
    catalogSynced += 1;
  }

  // Insert remaining PDF-only stock items (not currently listed individually on Supabase catalog)
  let pdfOnlySynced = 0;
  for (let i = 0; i < PDF_STOCK_ROWS.length; i++) {
    const row = PDF_STOCK_ROWS[i];
    if (matchedPdfNames.has(row.name.trim().toLowerCase())) continue;

    const sku = slugSku(row.name, i);
    const [existing] = await db
      .select()
      .from(products)
      .where(eq(products.sku, sku))
      .limit(1);

    const fallbackImg = row.stockCategory.toLowerCase().includes('relógio')
      ? '/src/assets/images/product_relogio_classico_1795140075491.jpg'
      : row.stockCategory.toLowerCase().includes('ouro')
        ? '/src/assets/images/product_ouro_18k_1795140074737.jpg'
        : '/src/assets/images/product_prata_925_1795140075389.jpg';

    if (!existing) {
      const [inserted] = await db
        .insert(products)
        .values({
          sku,
          name: row.name,
          description: `Peça registrada no inventário da WH Store (${row.stockCategory}).`,
          category: row.stockCategory,
          stockCategory: row.stockCategory,
          warrantyCode: row.warrantyCode,
          imageUrl: fallbackImg,
          extraImages: '[]',
          videoUrl: '',
          installmentsText: '',
          costPrice: row.costPrice.toFixed(2),
          suggestedPrice: row.suggestedPrice.toFixed(2),
          salePrice: row.salePrice.toFixed(2),
          unitProfit: row.unitProfit.toFixed(2),
          purchasedQty: row.purchasedQty,
          soldQty: row.soldQty,
          stockQty: row.stockQty,
          minStock: 1,
          inCatalog: false,
          active: row.stockQty > 0,
        })
        .returning();

      if (inserted && row.stockQty > 0) {
        await db.insert(stockMovements).values({
          productId: inserted.id,
          productName: inserted.name,
          type: 'entrada',
          quantity: row.stockQty,
          previousStock: 0,
          newStock: row.stockQty,
          reason: 'Importação inicial (Inventário PDF)',
          createdByEmail: 'sistema@whstore.com.br',
        });
      }
      pdfOnlySynced += 1;
    }
  }

  let supabaseOutOfStockSynced = 0;
  if (outOfStockUpdatesForSupabase.length > 0) {
    const pushRes = await syncProductsStockToSupabase(
      outOfStockUpdatesForSupabase,
      supabaseApiKey
    );
    supabaseOutOfStockSynced = pushRes.updated;
  }

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(products);

  return {
    catalogSynced,
    pdfOnlySynced,
    totalProducts: Number(total || 0),
    supabaseOutOfStockSynced,
  };
}

export async function ensureChristmasKitProduct(): Promise<void> {
  const existingRows = await db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
    })
    .from(products);

  const alreadyExists = existingRows.some(
    (p) => p.sku === CHRISTMAS_GIFT_SKU || isChristmasGiftProductName(p.name)
  );
  if (alreadyExists) return;

  const priorSeedMove = await db
    .select({ id: stockMovements.id })
    .from(stockMovements)
    .where(eq(stockMovements.reason, 'Cadastro inicial — Kit Natalino em estoque'))
    .limit(1);
  if (priorSeedMove.length > 0) return;

  const [inserted] = await db
    .insert(products)
    .values({
      sku: CHRISTMAS_GIFT_SKU,
      name: CHRISTMAS_GIFT_NAME,
      description: 'Kit Natalino especial WH Store.',
      category: 'Kits para presentear',
      stockCategory: 'Embalagens',
      warrantyCode: '',
      imageUrl: '/src/assets/images/product_prata_925_1795140075389.jpg',
      extraImages: '[]',
      videoUrl: '',
      installmentsText: '',
      costPrice: '0.00',
      suggestedPrice: '0.00',
      salePrice: '0.00',
      unitProfit: '0.00',
      purchasedQty: 10,
      soldQty: 0,
      stockQty: 10,
      minStock: 1,
      inCatalog: false,
      active: true,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted) {
    await db.insert(stockMovements).values({
      productId: inserted.id,
      productName: inserted.name,
      type: 'entrada',
      quantity: 10,
      previousStock: 0,
      newStock: 10,
      reason: 'Cadastro inicial — Kit Natalino em estoque',
      createdByEmail: 'sistema@whstore.com.br',
    });
  }
}

export async function importPdfCommercialDataIfNeeded() {
  // 1. Ensure store settings reflect WH Store real WhatsApp
  const settingsRows = await db.select().from(storeSettings).limit(1);
  if (settingsRows.length === 0) {
    await db.insert(storeSettings).values({
      whatsappNumber: '5581989947016',
      storeName: 'WH Store',
    });
  } else if (settingsRows[0].whatsappNumber === '5511999999999') {
    await db
      .update(storeSettings)
      .set({ whatsappNumber: '5581989947016', updatedAt: new Date() })
      .where(eq(storeSettings.id, settingsRows[0].id));
  }

  // 2. Sync all 108 Supabase catalog products + 120 PDF inventory items if products < 100
  const [{ prodTotal }] = await db
    .select({ prodTotal: sql<number>`count(*)::int` })
    .from(products);
  if (Number(prodTotal || 0) < 50) {
    await syncCatalogAndPdfProducts();
  }

  // 2B. Ensure Kit Natalino exists once in stock as a normal editable product (open price)
  await ensureChristmasKitProduct();

  // 3. Seed 54 PDF Customers if customers table is empty
  const [{ custTotal }] = await db
    .select({ custTotal: sql<number>`count(*)::int` })
    .from(customers);
  const customerIdByName = new Map<string, { id: number; phone: string }>();

  if (Number(custTotal || 0) === 0) {
    const insertedCusts = await db
      .insert(customers)
      .values(
        PDF_CUSTOMERS.map((c) => ({
          name: c.name,
          phone: c.phone,
          notes: '',
          preferences: c.preferences,
          pieceTypesSummary: c.pieceTypesSummary,
          totalShippingPaid: c.shippingPaid.toFixed(2),
          historicalPurchasesCount: c.purchasesCount,
          historicalTotalSpent: c.totalSpent.toFixed(2),
          lastPurchaseDate: c.lastPurchaseDate,
        }))
      )
      .returning();

    for (const c of insertedCusts) {
      customerIdByName.set(c.name.trim().toLowerCase(), { id: c.id, phone: c.phone });
    }
  } else {
    const existingCusts = await db.select().from(customers);
    for (const c of existingCusts) {
      customerIdByName.set(c.name.trim().toLowerCase(), { id: c.id, phone: c.phone });
    }
  }

  // 4. Seed all 116 historical sales from PDF Pages 4-5 + Cash ledger (Pages 11-13) if no historical orders exist
  const [{ histOrdersCount }] = await db
    .select({ histOrdersCount: sql<number>`count(*)::int` })
    .from(orders)
    .where(eq(orders.source, 'historico_pdf'));

  if (Number(histOrdersCount || 0) === 0) {
    // Compute average margin ratio per month so estimated_profit matches Page 1 cleanly
    const monthTotals = new Map<string, number>();
    for (const o of PDF_ORDERS) {
      monthTotals.set(o.billingMonth, (monthTotals.get(o.billingMonth) || 0) + o.totalAmount);
    }

    const orderInserts = PDF_ORDERS.map((o, idx) => {
      const custInfo = customerIdByName.get(o.customerName.trim().toLowerCase());
      const monthTarget = PDF_MONTHLY_ESTIMATED_PROFIT[o.billingMonth]?.profit || 0;
      const monthSum = monthTotals.get(o.billingMonth) || 1;
      const estProfit = Number(((o.totalAmount / monthSum) * monthTarget).toFixed(2));
      const estCost = Number(Math.max(0, o.totalAmount - estProfit).toFixed(2));

      const paymentStatus =
        o.situacao === 'Pago' ? 'pago' : o.situacao === 'Parcial' ? 'parcial' : 'pendente';
      const status = o.situacao === 'Pago' ? 'pago' : 'confirmado';
      const saleTs = new Date(`${o.saleDate}T12:00:00Z`);
      const payTs =
        o.situacao === 'Pago'
          ? new Date(`${o.paymentDate || o.saleDate}T14:00:00Z`)
          : o.situacao === 'Parcial'
            ? new Date(`${o.saleDate}T14:00:00Z`)
            : null;

      return {
        orderCode: `WH-${o.saleDate.replace(/-/g, '').slice(2)}-${String(idx + 1).padStart(3, '0')}`,
        customerId: custInfo?.id ?? null,
        customerName: o.customerName,
        customerPhone: custInfo?.phone ?? '',
        source: 'historico_pdf',
        status,
        paymentStatus,
        paymentMethod: o.paymentMethod || (o.situacao === 'Pendente' ? 'A definir' : 'Não informado'),
        itemsSummary: o.itemsSummary,
        warrantyCodes: o.warrantyCodes,
        couponDiscount: o.couponDiscount,
        subtotal: o.subtotal.toFixed(2),
        discount: '0.00',
        shippingCost: o.shippingCost.toFixed(2),
        totalAmount: o.totalAmount.toFixed(2),
        paidAmount: o.paidAmount.toFixed(2),
        remainingAmount: o.remainingAmount.toFixed(2),
        totalCost: estCost.toFixed(2),
        estimatedProfit: estProfit.toFixed(2),
        saleDate: o.saleDate,
        paymentDate: o.paymentDate || (o.situacao === 'Pago' ? o.saleDate : null),
        billingMonth: o.billingMonth,
        stockDeducted: true,
        whatsappMessage: '',
        notes:
          o.situacao === 'Parcial'
            ? `Pagamento parcial: já pago R$ ${o.paidAmount.toFixed(2)} · falta receber R$ ${o.remainingAmount.toFixed(2)}`
            : '',
        confirmedAt: saleTs,
        paidAt: payTs,
        createdAt: saleTs,
        updatedAt: saleTs,
      };
    });

    const insertedOrders = await db.insert(orders).values(orderInserts).returning();

    // Seed corresponding cash ledger movements (Pages 11-13)
    const finInserts: Array<typeof financialEntries.$inferInsert> = [];

    for (let i = 0; i < PDF_ORDERS.length; i++) {
      const raw = PDF_ORDERS[i];
      const ord = insertedOrders[i];
      if (raw.paidAmount > 0) {
        const payDate =
          raw.customerName === 'Glisi' && raw.saleDate === '2026-11-10'
            ? '2026-11-20'
            : raw.paymentDate || raw.saleDate;

        finInserts.push({
          type: 'receita',
          category: raw.situacao === 'Parcial' ? 'Recebimento Parcial' : 'Venda Confirmada',
          description:
            raw.situacao === 'Parcial'
              ? `Venda · ${raw.customerName} (pagamento parcial)`
              : `Venda · ${raw.customerName}`,
          paymentMethod: raw.paymentMethod || '',
          amount: raw.paidAmount.toFixed(2),
          costAmount: raw.situacao === 'Pago' ? ord.totalCost : '0.00',
          status: 'liquidado',
          dueDate: payDate,
          orderId: ord.id,
          createdByEmail: 'historico@whstore.com.br',
          createdAt: new Date(`${payDate}T14:00:00Z`),
        });
      }
      if (raw.remainingAmount > 0) {
        finInserts.push({
          type: 'a_receber',
          category: raw.situacao === 'Parcial' ? 'Saldo Parcial a Receber' : 'Venda Pendente',
          description: `${raw.customerName} — ${raw.itemsSummary.slice(0, 90)}`,
          paymentMethod: raw.paymentMethod || '',
          amount: raw.remainingAmount.toFixed(2),
          costAmount: '0.00',
          status: 'pendente',
          dueDate: raw.saleDate,
          orderId: ord.id,
          createdByEmail: 'historico@whstore.com.br',
          createdAt: new Date(`${raw.saleDate}T12:00:00Z`),
        });
      }
    }

    for (const s of PDF_CASH_SAIDAS) {
      finInserts.push({
        type: 'despesa',
        category: s.category,
        description: s.description,
        paymentMethod: s.paymentMethod,
        amount: s.amount.toFixed(2),
        costAmount: '0.00',
        status: 'liquidado',
        dueDate: s.dueDate,
        orderId: null,
        createdByEmail: 'historico@whstore.com.br',
        createdAt: new Date(`${s.dueDate}T18:00:00Z`),
      });
    }

    if (finInserts.length > 0) {
      await db.insert(financialEntries).values(finInserts);
    }
  }

  // 5. Seed all 45 Investments from PDF Page 10 if investments table is empty
  const [{ invTotal }] = await db
    .select({ invTotal: sql<number>`count(*)::int` })
    .from(investments);
  if (Number(invTotal || 0) === 0) {
    await db.insert(investments).values(
      PDF_INVESTMENTS.map((inv) => ({
        investmentDate: inv.investmentDate,
        supplier: inv.supplier,
        description: inv.description,
        totalAmount: inv.totalAmount.toFixed(2),
        paymentInfo: inv.paymentInfo,
        installmentsCount: inv.installmentsCount,
        installmentAmount: inv.installmentAmount.toFixed(2),
        installmentsPeriod: inv.installmentsPeriod,
        startMonth: inv.startMonth,
        endMonth: inv.endMonth,
        createdByEmail: 'historico@whstore.com.br',
      }))
    );
  }
}

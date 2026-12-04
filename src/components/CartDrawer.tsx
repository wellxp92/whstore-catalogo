import React, { useState } from 'react';
import {
  X,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  MessageCircle,
  Truck,
  ExternalLink,
  Check,
  Copy,
} from 'lucide-react';
import { CartItem } from '../types.ts';
import { resolveApiUrl } from '../lib/apiUrl.ts';
import { FALLBACK_PRODUCT_IMAGE, formatCurrency } from '../services/storage.ts';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onClearCart: () => void;
  whatsappNumber: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  onUpdateQuantity,
  onClearCart,
  whatsappNumber,
}) => {
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [intentResult, setIntentResult] = useState<{
    orderCode: string;
    whatsappUrl: string;
    whatsappMessage: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const totalItemsCount = items.reduce((acc, curr) => acc + curr.quantity, 0);
  const totalPrice = items.reduce(
    (acc, curr) => acc + curr.product.price * curr.quantity,
    0
  );
  const hasOpenPriceItems = items.some((curr) => curr.product.price <= 0);

  const freeShippingThreshold = 200;
  const hasFreeShipping = totalPrice >= freeShippingThreshold;
  const freeShippingProgress = Math.min(
    100,
    Math.round((totalPrice / freeShippingThreshold) * 100)
  );
  const amountToFreeShipping = Math.max(0, freeShippingThreshold - totalPrice);

  const buildDirectWhatsAppUrl = (clientInfo?: { name: string; phone: string; code?: string }) => {
    const cleanNumber = whatsappNumber.replace(/\D/g, '');
    let message = `*NOVO PEDIDO — WH STORE*\n_Joias & Acessórios_\n\n`;
    if (clientInfo?.code) {
      message += `*Código:* #${clientInfo.code}\n`;
    }
    if (clientInfo?.name) {
      message += `*Cliente:* ${clientInfo.name}\n`;
    }
    if (clientInfo?.phone) {
      message += `*WhatsApp:* ${clientInfo.phone}\n`;
    }
    if (clientInfo?.name || clientInfo?.phone || clientInfo?.code) {
      message += `\n`;
    }
    message += `Olá! Gostaria de finalizar meu pedido pelo catálogo com as seguintes peças:\n\n`;
    message += `──────────────────────\n*ITENS SELECIONADOS:*\n`;

    items.forEach((item, index) => {
      const subtotal = item.product.price * item.quantity;
      message += `• ${item.quantity}x ${item.product.name}\n`;
      if (item.product.price > 0) {
        message += `  Preço: ${formatCurrency(item.product.price)} (Subtotal: ${formatCurrency(subtotal)})\n`;
      } else {
        message += `  Valor: A definir (confirmar com a loja)\n`;
      }
      if (item.product.category) {
        message += `  Cat: ${item.product.category}\n`;
      }
      if (index < items.length - 1) {
        message += `\n`;
      }
    });

    message += `\n──────────────────────\n`;
    message += `*Total de peças:* ${totalItemsCount} ${totalItemsCount === 1 ? 'item' : 'itens'}\n`;
    message += `*VALOR TOTAL:* ${formatCurrency(totalPrice)}${
      hasOpenPriceItems ? ' (+ item com valor a definir)' : ''
    }\n`;
    if (hasFreeShipping) {
      message += `🚚 *FRETE GRÁTIS APLICADO (Pedido acima de R$ 200)*\n`;
    }
    message += `\nPor favor, confirme a disponibilidade e me envie a chave PIX ou link de pagamento.\nObrigado!`;

    return {
      message,
      url: `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`,
    };
  };

  const handleConfirmAndSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    setError(null);
    setSubmitting(true);

    const trimmedName = customerName.trim();
    const trimmedPhone = customerPhone.trim();

    const buildStaticFallbackIntent = () => {
      const orderCode = `WH-${Date.now().toString(36).slice(-5).toUpperCase()}`;
      const fallbackWa = buildDirectWhatsAppUrl({
        name: trimmedName,
        phone: trimmedPhone,
        code: orderCode,
      });
      return {
        orderCode,
        whatsappUrl: fallbackWa.url,
        whatsappMessage: fallbackWa.message,
      };
    };

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch(resolveApiUrl('/api/public/whatsapp-intent'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          customerName: trimmedName,
          customerPhone: trimmedPhone,
          whatsappNumber,
          items: items.map((i) => ({
            externalId: i.product.id,
            name: i.product.name,
            category: i.product.category,
            price: i.product.price,
            imageUrl: i.product.image,
            quantity: i.quantity,
          })),
        }),
      }).finally(() => window.clearTimeout(timeoutId));

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        // Static Netlify hosting without Express backend: proceed smoothly with direct WhatsApp order
        setIntentResult(buildStaticFallbackIntent());
        setShowCheckoutForm(false);
        onClearCart();
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 400 && data?.error) {
          throw new Error(data.error);
        }
        setIntentResult(buildStaticFallbackIntent());
        setShowCheckoutForm(false);
        onClearCart();
        return;
      }

      setIntentResult({
        orderCode: data.orderCode,
        whatsappUrl: data.whatsappUrl,
        whatsappMessage: data.whatsappMessage,
      });
      setShowCheckoutForm(false);
      onClearCart();
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError' && err.message.includes('obrigatóri')) {
        setError(err.message);
      } else {
        setIntentResult(buildStaticFallbackIntent());
        setShowCheckoutForm(false);
        onClearCart();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const directWa = buildDirectWhatsAppUrl();

  const handleCopy = async () => {
    if (!intentResult) return;
    try {
      await navigator.clipboard.writeText(intentResult.whatsappMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        onClick={() => {
          setIntentResult(null);
          setShowCheckoutForm(false);
          onClose();
        }}
        className="absolute inset-0 bg-black/60 backdrop-blur-2xs transition-opacity duration-200"
      />

      {/* Drawer Panel */}
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col border-l border-neutral-200">
          {/* Drawer Header */}
          <div className="px-5 py-4 bg-white border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-full bg-black text-white flex items-center justify-center">
                <ShoppingBag className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="font-serif font-bold text-black text-base">
                  Sua Sacola
                </h2>
                <p className="text-[11px] text-neutral-500">
                  {totalItemsCount} {totalItemsCount === 1 ? 'peça' : 'peças'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setIntentResult(null);
                setShowCheckoutForm(false);
                onClose();
              }}
              className="w-8 h-8 rounded-full text-neutral-500 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Fechar sacola"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Free Shipping Dynamic Progress Bar */}
          {items.length > 0 && !intentResult && (
            <div className="px-5 py-2.5 bg-neutral-50 border-b border-neutral-200 text-xs">
              <div className="flex items-center justify-between text-[11px] font-medium text-black mb-1.5">
                <span className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  {hasFreeShipping ? (
                    <strong className="text-black">
                      Parabéns! Você ganhou Frete Grátis!
                    </strong>
                  ) : (
                    <span>
                      Faltam <strong>{formatCurrency(amountToFreeShipping)}</strong> para{' '}
                      <strong>Frete Grátis</strong>
                    </span>
                  )}
                </span>
                <span className="font-mono text-neutral-500">{freeShippingProgress}%</span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-black h-full rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${freeShippingProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-neutral-100">
            {intentResult ? (
              <div className="py-4 space-y-4">
                <div className="p-4 rounded-xl bg-black text-white space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider text-neutral-300 font-semibold">
                    Intenção de Compra Registrada
                  </p>
                  <h3 className="font-serif text-xl font-bold">
                    Pedido #{intentResult.orderCode}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    Clique abaixo para enviar seu pedido pelo WhatsApp. A reserva definitiva acontece após nossa confirmação.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-neutral-600">
                      Mensagem preparada
                    </span>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-black hover:underline cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copied ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                  <pre className="text-xs text-neutral-700 whitespace-pre-wrap font-sans leading-relaxed">
                    {intentResult.whatsappMessage}
                  </pre>
                </div>

                <a
                  href={intentResult.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm tracking-wide shadow-xs transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Abrir WhatsApp Agora</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => {
                    setIntentResult(null);
                    onClose();
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Continuar no Catálogo
                </button>
              </div>
            ) : items.length > 0 ? (
              <>
                {items.map((item) => (
                  <div key={item.product.id} className="py-3 flex gap-3 items-center">
                    <img
                      src={
                        item.product.image && item.product.image.trim()
                          ? item.product.image
                          : FALLBACK_PRODUCT_IMAGE
                      }
                      alt={item.product.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                      }}
                    />

                    <div className="flex-1 min-w-0">
                      <span className="text-[9px] uppercase font-semibold text-neutral-500 tracking-wider">
                        {item.product.category}
                      </span>
                      <h4 className="text-xs sm:text-sm font-medium text-black truncate">
                        {item.product.name}
                      </h4>
                      {item.product.price > 0 ? (
                        <p className="text-xs sm:text-sm font-bold text-black mt-0.5">
                          {formatCurrency(item.product.price)}
                        </p>
                      ) : (
                        <p className="text-xs sm:text-sm font-semibold text-amber-700 mt-0.5">
                          Valor a definir
                        </p>
                      )}

                      <div className="flex items-center gap-2.5 mt-1.5">
                        <div className="flex items-center border border-neutral-300 rounded-lg bg-neutral-50 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(item.product.id, item.quantity - 1)
                            }
                            className="px-2 py-1 text-black hover:bg-neutral-200 transition-colors cursor-pointer"
                            title="Diminuir quantidade"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 py-0.5 text-xs font-semibold text-black min-w-6 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuantity(item.product.id, item.quantity + 1)
                            }
                            className="px-2 py-1 text-black hover:bg-neutral-200 transition-colors cursor-pointer"
                            title="Aumentar quantidade"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.product.id, 0)}
                          className="text-neutral-400 hover:text-black p-1 transition-colors cursor-pointer"
                          title="Remover produto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {showCheckoutForm && (
                  <form
                    id="wh-cart-intent-form"
                    onSubmit={handleConfirmAndSendWhatsApp}
                    className="py-4 space-y-3 border-t border-neutral-200"
                  >
                    <p className="text-xs font-semibold text-black">
                      Informe seus dados para gerar o código do pedido:
                    </p>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Seu nome completo *"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-neutral-300 rounded-lg focus:outline-none focus:border-black"
                    />
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Seu WhatsApp com DDD (ex: 81 99999-9999) *"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-neutral-300 rounded-lg focus:outline-none focus:border-black"
                    />
                    {error && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                        {error}
                      </div>
                    )}
                  </form>
                )}
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <div className="w-12 h-12 rounded-full bg-neutral-100 text-neutral-400 flex items-center justify-center mb-3">
                  <ShoppingBag className="w-6 h-6 stroke-1" />
                </div>
                <h3 className="font-serif font-medium text-black text-base mb-1">
                  Sua sacola está vazia
                </h3>
                <p className="text-xs text-neutral-500 max-w-xs mb-4 font-light">
                  Explore nosso catálogo e selecione as joias ou kits desejados.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full text-xs font-semibold bg-black text-white hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  Ver Catálogo
                </button>
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          {items.length > 0 && !intentResult && (
            <div className="p-5 bg-neutral-50 border-t border-neutral-200">
              <div className="space-y-1.5 mb-4 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Quantidade de peças</span>
                  <span className="font-medium text-black">{totalItemsCount}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-neutral-200">
                  <span className="font-serif font-bold text-black text-sm sm:text-base">
                    Total
                  </span>
                  <div className="text-right">
                    <span className="text-xl sm:text-2xl font-extrabold text-black tracking-tight">
                      {formatCurrency(totalPrice)}
                    </span>
                    {hasOpenPriceItems && (
                      <p className="text-[11px] font-medium text-amber-700">
                        + item com valor a definir
                      </p>
                    )}
                  </div>
                </div>
                {hasFreeShipping && (
                  <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold pt-1">
                    <Truck className="w-3.5 h-3.5" />
                    <span>Frete Grátis aplicado ao seu pedido!</span>
                  </div>
                )}
              </div>

              {showCheckoutForm ? (
                <div className="space-y-2">
                  <button
                    type="submit"
                    form="wh-cart-intent-form"
                    disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm tracking-wide shadow-xs transition-all cursor-pointer disabled:opacity-60"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Registrando pedido...'
                        : 'Confirmar e Abrir WhatsApp'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                  <a
                    href={directWa.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center text-[11px] text-neutral-500 hover:text-black underline"
                  >
                    Ou enviar mensagem direta sem cadastro
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCheckoutForm(true)}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-xs sm:text-sm tracking-wide shadow-xs transition-all active:scale-98 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Finalizar no WhatsApp</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                </button>
              )}

              <div className="flex items-center justify-between mt-2.5 text-[10px] text-neutral-400">
                <span>Atendimento direto pelo WhatsApp</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowCheckoutForm(false);
                    onClearCart();
                  }}
                  className="hover:text-black underline transition-colors cursor-pointer"
                >
                  Esvaziar sacola
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

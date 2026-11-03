import { createZodDto as createZodDtoBase } from 'nestjs-zod';

type Base = typeof createZodDtoBase;

/* createZodDto + обход бага nestjs-zod × @nestjs/swagger: у полей верхнего уровня nullable
   приходит как `type: ['string', 'null']`, а swagger читает массив в `type` как «массив строк»
   (в клиенте — string[] вместо string | null). Переписываем такие поля в `anyOf`. */
export const createZodDto = ((schema: Parameters<Base>[0]) => {
  const Dto = createZodDtoBase(schema) as ReturnType<Base> & { _OPENAPI_METADATA_FACTORY?: () => Record<string, Record<string, unknown>> };
  const factory = Dto._OPENAPI_METADATA_FACTORY;
  if (factory) {
    Dto._OPENAPI_METADATA_FACTORY = () => {
      const meta = factory.call(Dto);
      for (const prop of Object.values(meta ?? {})) {
        const t = prop.type;
        if (Array.isArray(t) && t.includes('null')) {
          const rest = t.filter(x => x !== 'null');
          const { items, ...others } = prop;
          const inner: Record<string, unknown> = rest.length === 1 ? { type: rest[0] } : { type: rest };
          // Свойства самого значения (format, enum, items…) — внутрь варианта
          for (const k of ['format', 'enum', 'pattern', 'minimum', 'maximum', 'minLength', 'maxLength', 'properties', 'additionalProperties']) {
            if (k in others) {
              inner[k] = others[k];
              delete others[k];
            }
          }
          if (items) inner.items = items;
          Object.keys(prop).forEach(k => delete prop[k]);
          Object.assign(prop, others, { type: '', anyOf: [inner, { type: 'null' }] });
        }
      }
      return meta;
    };
  }
  return Dto;
}) as Base;

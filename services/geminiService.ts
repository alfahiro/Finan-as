import { GoogleGenAI, Type } from "@google/genai";
import { Transaction } from "../types";

const apiKey = process.env.API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export const getFinancialAdvice = async (transactions: Transaction[]) => {
  if (!ai) {
    return ["Mantenha o foco na economia mensal.", "Revise seus gastos por categoria regularmente."];
  }
  const summary = transactions.reduce((acc, t) => {
    const key = t.category;
    if (!acc[key]) acc[key] = 0;
    acc[key] += t.type === 'EXPENSE' ? t.amount : 0;
    return acc;
  }, {} as Record<string, number>);

  const totalIncome = transactions
    .filter(t => t.type === 'INCOME')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter(t => t.type === 'EXPENSE')
    .reduce((sum, t) => sum + t.amount, 0);

  const prompt = `
    Aja como um consultor financeiro sênior. Analise as seguintes finanças e dê 3 dicas práticas e curtas em português:
    - Renda Total: R$ ${totalIncome.toFixed(2)}
    - Gastos Variáveis Registrados: R$ ${totalExpense.toFixed(2)}
    - Gastos Variáveis por Categoria: ${JSON.stringify(summary)}
    - Saldo Real Atual (sem considerar fixas pendentes): R$ ${(totalIncome - totalExpense).toFixed(2)}
    
    Responda em formato JSON com uma lista de dicas.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tips: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          }
        }
      }
    });

    return JSON.parse(response.text || '{"tips": []}').tips as string[];
  } catch (error) {
    console.error("Gemini Error:", error);
    return ["Mantenha o foco na economia mensal.", "Revise seus gastos por categoria regularmente."];
  }
};

// Fixed: Implemented parseVoiceCommand to handle voice input processing
export const parseVoiceCommand = async (base64Audio: string) => {
  if (!ai) {
    throw new Error("GEMINI_API_KEY não configurada");
  }
  const prompt = `
    Analise o comando de voz em português e converta em um objeto JSON para um app de finanças.
    Extraia descrição, valor, tipo (INCOME ou EXPENSE), categoria (Salário, Investimentos, Alimentação, Moradia, Transporte, Lazer, Saúde, Educação, Outros) e forma de pagamento (Pix, Cartão de Crédito, Cartão de Débito, Dinheiro, Boleto, Transferência) se mencionados.
    Se o valor não for claro, tente inferir. Se a categoria não for clara, use Outros. Se a forma de pagamento não for mencionada, use Pix.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: "audio/wav",
                data: base64Audio
              }
            }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            description: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            type: { type: Type.STRING },
            category: { type: Type.STRING },
            paymentMethod: { type: Type.STRING }
          },
          required: ["description", "amount", "type", "category", "paymentMethod"]
        }
      }
    });

    return JSON.parse(response.text || '{}');
  } catch (error) {
    console.error("Voice Parse Error:", error);
    throw error;
  }
};

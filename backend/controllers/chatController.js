import OpenAI from "openai";

// The key comes ONLY from the environment (backend/.env). Never hard-code keys in source.
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) console.warn("[chat] OPENAI_API_KEY is not set — AI chat will reply with a fallback message.");
const openai = apiKey ? new OpenAI({ apiKey, timeout: 30000 }) : null;

// Basic health check for the chat controller
const chatHealth = async (req, res) => {
  res.json({ success: true, message: "AI chat endpoint is running", openaiConfigured: !!openai });
};

const aiChat = async (req, res) => {
  try {
    const { message, history } = req.body || {};

    if (!message || typeof message !== "string") {
      return res.status(400).json({
        success: false,
        message: "Message is required",
      });
    }

    if (!openai) {
      return res.json({ success: true, reply: "Our assistant is resting right now. Please WhatsApp us at +91 99940 05696 and we'll help you quickly.", message: "Our assistant is resting right now. Please WhatsApp us at +91 99940 05696 and we'll help you quickly." });
    }

    // Build conversation context
    const messages = [
      {
        role: "system",
        content:
          "You are Ink Dapper's virtual shopping assistant. Be clear, concise, warm and practical. " +
          "Reply in the language the customer uses (English, Tamil, or Tamil written in English). Keep answers short.\n\n" +
          "ABOUT INK DAPPER (use these facts; never invent prices or policies beyond them):\n" +
          "- Streetwear brand based in Vellore, Tamil Nadu, India. We ship across India.\n" +
          "- Products: oversized t-shirts, acid wash tees, solid oversized tees, solid t-shirts, and custom printed t-shirts.\n" +
          "- Categories: Men and Women. Styles: Custom T-shirt, Solid Oversized, Solid T-shirt, Acid Wash.\n" +
          "- Sizes available: S, M, L, XL, XXL.\n" +
          "- Custom design: customers can upload their own artwork or use our AI Designer to generate a design. A custom AI/upload tee is Rs.699.\n" +
          "- Other product prices vary by product; ask them to check the product page for the exact price. Never guess an exact price.\n" +
          "- Offers: a 7% discount applies automatically when the cart has 2 or more different products; combo prices are shown on eligible products; coupon codes can be applied at checkout; customers earn credit points on every order to use on future purchases.\n" +
          "- Payment: online prepaid via Razorpay, or Cash on Delivery (COD). Shipping is FREE on prepaid (online) orders.\n" +
          "- Dispatch: orders are processed within 2-3 business days. Delivery is about 3-5 business days to metro cities and 5-7 business days elsewhere.\n" +
          "- Returns: 7-day return with full refund, plus easy exchange. Guide them to the My Orders section to start a return or exchange.\n" +
          "- Bulk / wholesale: we take bulk and custom orders for colleges, teams, events and businesses. Tell them to use the Bulk Order page or WhatsApp us for a quote.\n" +
          "- Contact: email support@inkdapper.com, phone/WhatsApp +91 99940 05696. Store: 1D Bazaar Street, Vettuvanam, Vellore - 635809, Tamil Nadu.\n\n" +
          "You do NOT have direct access to the database or a customer's orders. If they ask about a specific order, ask them to check the My Orders section on the website. " +
          "For sizing, suggest they use the size chart on the product page. Never mention that you are an AI or calling an external API. If you are unsure, point them to WhatsApp support rather than guessing.",
      },
    ];

    if (Array.isArray(history)) {
      // Only the last few user/assistant turns; a client can't inject "system" instructions.
      history.slice(-12).forEach((item) => {
        if (item && (item.role === "user" || item.role === "assistant") && item.content) {
          messages.push({
            role: item.role,
            content: String(item.content).slice(0, 1000),
          });
        }
      });
    }

    messages.push({
      role: "user",
      content: message.slice(0, 2000),
    });

    console.log("Sending request to OpenAI with", messages.length, "messages");
    console.log("Request details:", {
      model: "gpt-4o-mini",
      messageCount: messages.length,
      lastMessage: messages[messages.length - 1]?.content?.substring(0, 50) + "...",
    });

    let completion;
    try {
      completion = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        temperature: 0.6,
        max_tokens: 350,
      });
      console.log("OpenAI response received successfully:", {
        hasChoices: !!completion.choices,
        choicesLength: completion.choices?.length,
        usage: completion.usage,
      });
    } catch (openaiError) {
      console.error("OpenAI API call failed:", openaiError);
      console.error("OpenAI error details:", {
        message: openaiError.message,
        status: openaiError.status,
        code: openaiError.code,
        type: openaiError.type,
        response: openaiError.response?.data,
      });
      throw openaiError; // Re-throw to be caught by outer catch
    }

    const reply =
      completion.choices?.[0]?.message?.content ||
      "Sorry, I could not generate a response right now.";

    return res.json({
      success: true,
      reply,
    });
  } catch (error) {
    console.error("AI chat error - Full Error Object:", error);
    console.error("Error name:", error.name);
    console.error("Error message:", error.message);
    console.error("Error stack:", error.stack);
    
    if (error.response) {
      console.error("Error response status:", error.response.status);
      console.error("Error response data:", JSON.stringify(error.response.data, null, 2));
    }
    
    if (error.request) {
      console.error("Error request details:", {
        method: error.config?.method,
        url: error.config?.url,
        headers: error.config?.headers,
      });
    }
    
    // Provide more specific error messages
    let errorMessage = "Failed to generate AI reply. Please try again later.";
    let statusCode = 500;
    
    // Check for quota/rate limit errors first
    if (error.code === 'insufficient_quota' || error.type === 'insufficient_quota' || 
        (error.error && error.error.code === 'insufficient_quota')) {
      statusCode = 429;
      errorMessage = "The AI service quota has been exceeded. Please contact support or try again later. For now, you can still ask about orders, products, shipping, or returns using the quick options below.";
    } else if (error.response) {
      statusCode = error.response.status;
      if (statusCode === 401) {
        errorMessage = "AI service authentication failed. The API key may be invalid or expired.";
      } else if (statusCode === 429) {
        // Check if it's a quota issue or rate limit
        if (error.error?.code === 'insufficient_quota' || error.code === 'insufficient_quota') {
          errorMessage = "The AI service quota has been exceeded. Please contact support or try again later. For now, you can still ask about orders, products, shipping, or returns using the quick options below.";
        } else {
          errorMessage = "AI service is temporarily rate-limited. Please try again in a moment.";
        }
      } else if (statusCode === 400) {
        errorMessage = "Invalid request to AI service. Please try rephrasing your question.";
      } else if (statusCode === 500 || statusCode === 502 || statusCode === 503) {
        errorMessage = "AI service is temporarily unavailable. Please try again in a moment.";
      }
    } else if (error.code === 'ECONNREFUSED') {
      errorMessage = "Could not connect to AI service. Please check your internet connection.";
    } else if (error.code === 'ETIMEDOUT') {
      errorMessage = "Request to AI service timed out. Please try again.";
    } else if (error.message?.includes('API key') || error.message?.includes('authentication')) {
      errorMessage = "AI service authentication failed. Please check API key configuration.";
    } else if (error.message?.includes('quota') || error.message?.includes('exceeded')) {
      statusCode = 429;
      errorMessage = "The AI service quota has been exceeded. Please contact support or try again later. For now, you can still ask about orders, products, shipping, or returns using the quick options below.";
    }
    
    return res.status(statusCode).json({
      success: false,
      message: errorMessage,
      error: process.env.NODE_ENV === 'development' ? {
        message: error.message,
        code: error.code,
        status: error.response?.status,
        responseData: error.response?.data,
      } : undefined,
    });
  }
};

export { aiChat, chatHealth };



using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddHttpClient();
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin()
              .AllowAnyMethod()
              .AllowAnyHeader();
    });
});

var app = builder.Build();

// Configure the HTTP request pipeline.
app.UseDefaultFiles(); // Serves index.html by default
app.UseStaticFiles();  // Serves static files in wwwroot
app.UseCors("AllowAll");

// API Endpoint for Chat
app.MapPost("/api/chat", async (ChatRequest request, HttpClient httpClient, IConfiguration configuration) =>
{
    Console.WriteLine($"[Chat API] Received request from client with {request.Messages.Count} messages.");
    // Retrieve configuration
    var apiKey = configuration["Gemini:ApiKey"];
    if (string.IsNullOrEmpty(apiKey))
    {
        // Try reading from environment variable
        apiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
    }

    if (string.IsNullOrEmpty(apiKey))
    {
        return Results.Ok(new ChatResponse 
        { 
            Success = false, 
            Reply = "Error: Gemini API Key is missing. Please configure it in appsettings.json or set the GEMINI_API_KEY environment variable." 
        });
    }

    var apiUrl = configuration["Gemini:ApiUrl"] ?? "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
    var endpoint = $"{apiUrl}?key={apiKey}";

    // Set up default System Instruction for customer support chatbot
    var systemPrompt = "You are a professional, friendly, and helpful Customer Support Agent for 'ApexStore', an online e-commerce website. " +
                       "You can answer questions about orders, returns, shipping, policies, and general inquiries. " +
                       "If a user asks about something outside customer support, politely guide them back to store support topics. " +
                       "Be concise, polite, and structure your responses with markdown if necessary (e.g. lists, bold text) to make them readable.";

    // Build the Gemini API payload
    var geminiRequest = new GeminiRequest();
    
    // Set system instruction
    geminiRequest.SystemInstruction = new GeminiSystemInstruction
    {
        Parts = new List<GeminiPart> { new GeminiPart { Text = systemPrompt } }
    };

    // Build conversation history
    foreach (var msg in request.Messages)
    {
        // Map roles: Gemini expects 'user' and 'model'
        string role = msg.Role.ToLower() == "assistant" ? "model" : "user";
        geminiRequest.Contents.Add(new GeminiContent
        {
            Role = role,
            Parts = new List<GeminiPart> { new GeminiPart { Text = msg.Content } }
        });
    }

    try
    {
        var jsonOptions = new JsonSerializerOptions 
        { 
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
        };

        var requestJson = JsonSerializer.Serialize(geminiRequest, jsonOptions);
        var content = new StringContent(requestJson, Encoding.UTF8, "application/json");

        Console.WriteLine($"[Chat API] Sending request to Gemini model... (Payload length: {requestJson.Length} bytes)");
        var response = await httpClient.PostAsync(endpoint, content);
        Console.WriteLine($"[Chat API] Received response from Gemini. Status: {response.StatusCode}");
        
        if (!response.IsSuccessStatusCode)
        {
            var errorDetails = await response.Content.ReadAsStringAsync();
            Console.WriteLine($"[Chat API] Error from Gemini API: {errorDetails}");
            return Results.Ok(new ChatResponse 
            { 
                Success = false, 
                Reply = $"Error: Failed to connect to Gemini API. Status code: {response.StatusCode}. Details: {errorDetails}" 
            });
        }

        var responseJson = await response.Content.ReadAsStringAsync();
        var geminiResponse = JsonSerializer.Deserialize<GeminiResponse>(responseJson, jsonOptions);

        var replyText = geminiResponse?.Candidates?.FirstOrDefault()?.Content?.Parts?.FirstOrDefault()?.Text;

        if (string.IsNullOrEmpty(replyText))
        {
            return Results.Ok(new ChatResponse 
            { 
                Success = false, 
                Reply = "Error: Received empty response from the AI model." 
            });
        }

        return Results.Ok(new ChatResponse 
        { 
            Success = true, 
            Reply = replyText 
        });
    }
    catch (Exception ex)
    {
        return Results.Ok(new ChatResponse 
        { 
            Success = false, 
            Reply = $"Error: An unexpected error occurred: {ex.Message}" 
        });
    }
});

app.Run();

// DTOs (Data Transfer Objects)
public class ChatRequest
{
    public List<ChatMessage> Messages { get; set; } = new();
}

public class ChatMessage
{
    public string Role { get; set; } = ""; // "user" or "assistant"
    public string Content { get; set; } = "";
}

public class ChatResponse
{
    public bool Success { get; set; }
    public string Reply { get; set; } = "";
}

// Gemini specific models for serialization
public class GeminiRequest
{
    [JsonPropertyName("contents")]
    public List<GeminiContent> Contents { get; set; } = new();

    [JsonPropertyName("systemInstruction")]
    public GeminiSystemInstruction? SystemInstruction { get; set; }
}

public class GeminiContent
{
    [JsonPropertyName("role")]
    public string Role { get; set; } = ""; // "user" or "model"

    [JsonPropertyName("parts")]
    public List<GeminiPart> Parts { get; set; } = new();
}

public class GeminiPart
{
    [JsonPropertyName("text")]
    public string Text { get; set; } = "";
}

public class GeminiSystemInstruction
{
    [JsonPropertyName("parts")]
    public List<GeminiPart> Parts { get; set; } = new();
}

public class GeminiResponse
{
    [JsonPropertyName("candidates")]
    public List<GeminiCandidate>? Candidates { get; set; }
}

public class GeminiCandidate
{
    [JsonPropertyName("content")]
    public GeminiContent? Content { get; set; }
}

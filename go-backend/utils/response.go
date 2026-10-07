package utils

import (
	"encoding/json"
	"log"
	"net/http"
)

// WriteJSON writes the given payload as a JSON response. The payload is
// typically a map that includes "success" so every response keeps the
// same shape as the original PHP backend.
func WriteJSON(w http.ResponseWriter, status int, payload map[string]interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		log.Println("json encode error:", err)
	}
}

// Success sends a short success response with an optional message.
func Success(w http.ResponseWriter, status int, message string) {
	WriteJSON(w, status, map[string]interface{}{
		"success": true,
		"message": message,
	})
}

// Error sends a short error response. Database errors are logged to the
// Go console but never exposed to the user.
func Error(w http.ResponseWriter, status int, message string, logErr ...error) {
	if len(logErr) > 0 && logErr[0] != nil {
		log.Println("ERROR:", logErr[0])
	}
	WriteJSON(w, status, map[string]interface{}{
		"success": false,
		"message": message,
	})
}

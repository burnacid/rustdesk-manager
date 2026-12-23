package server

import (
	"encoding/base64"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

const testHBBSKey = "OeVuKk5nlHiXp+APNn0Y3pC1Iwpwn44JGqrQCsWqmBw="

func decodeClientConfig(t *testing.T, s string) map[string]string {
	t.Helper()
	r := []rune(s)
	for i, j := 0, len(r)-1; i < j; i, j = i+1, j-1 {
		r[i], r[j] = r[j], r[i]
	}
	b, err := base64.RawURLEncoding.DecodeString(string(r))
	if err != nil {
		t.Fatalf("decode config string: %v", err)
	}
	var m map[string]string
	if err := json.Unmarshal(b, &m); err != nil {
		t.Fatal(err)
	}
	return m
}

func TestClientSetup(t *testing.T) {
	t.Run("key from env", func(t *testing.T) {
		t.Setenv("HBBS_KEY", testHBBSKey)
		t.Setenv("PUBLIC_URL", "https://rd.example.com/")
		e := newEnv(t)
		e.login()
		code, body := e.admin("GET", "/admin/api/client-setup", "")
		if code != 200 {
			t.Fatalf("client-setup: %d %s", code, body)
		}
		m := jsonMap(t, body)
		if m["key"] != testHBBSKey || m["key_configured"] != true || m["id_server"] != "rd.example.com" ||
			m["api_server"] != "https://rd.example.com" {
			t.Fatalf("unexpected: %v", m)
		}
		cfg := decodeClientConfig(t, m["config_string"].(string))
		want := map[string]string{"host": "rd.example.com", "relay": "", "api": "https://rd.example.com", "key": testHBBSKey}
		for k, v := range want {
			if cfg[k] != v {
				t.Fatalf("config string %s = %q, want %q (%v)", k, cfg[k], v, cfg)
			}
		}
	})

	t.Run("key from file", func(t *testing.T) {
		f := filepath.Join(t.TempDir(), "id_ed25519.pub")
		if err := os.WriteFile(f, []byte(testHBBSKey+"\n"), 0o600); err != nil {
			t.Fatal(err)
		}
		t.Setenv("HBBS_KEY_FILE", f)
		t.Setenv("ID_SERVER", "hbbs.example.com")
		t.Setenv("RELAY_SERVER", "hbbr.example.com")
		e := newEnv(t)
		e.login()
		_, body := e.admin("GET", "/admin/api/client-setup", "")
		m := jsonMap(t, body)
		if m["key"] != testHBBSKey || m["id_server"] != "hbbs.example.com" || m["relay_server"] != "hbbr.example.com" {
			t.Fatalf("unexpected: %v", m)
		}
	})

	t.Run("no key", func(t *testing.T) {
		t.Setenv("HBBS_KEY_FILE", filepath.Join(t.TempDir(), "missing.pub"))
		e := newEnv(t)
		e.login()
		_, body := e.admin("GET", "/admin/api/client-setup", "")
		m := jsonMap(t, body)
		if m["key_configured"] != false || m["config_string"] != nil {
			t.Fatalf("unexpected: %v", m)
		}
	})

	t.Run("admin only", func(t *testing.T) {
		e := newEnv(t)
		e.login()
		e.admin("POST", "/admin/api/users", `{"name":"alice","password":"alice-pass"}`)
		alice := newEnv2(e)
		alice.admin("POST", "/admin/api/auth/login", `{"username":"alice","password":"alice-pass"}`)
		if code, _ := alice.admin("GET", "/admin/api/client-setup", ""); code != 403 {
			t.Fatalf("non-admin got client setup: %d", code)
		}
	})
}

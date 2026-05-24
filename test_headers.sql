CREATE OR REPLACE FUNCTION test_headers() RETURNS JSON AS $$
BEGIN
  RETURN current_setting('request.headers', true)::json;
END;
$$ LANGUAGE plpgsql;

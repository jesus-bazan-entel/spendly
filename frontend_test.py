#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime

class FrontendTester:
    def __init__(self, base_url="https://cash-flow-app-88.preview.emergentagent.com"):
        self.base_url = base_url
        self.session_token = "test_session_1763837050303"
        self.tests_run = 0
        self.tests_passed = 0

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            status = "✅ PASS"
        else:
            status = "❌ FAIL"
        
        result = f"{status} - {name}"
        if details:
            result += f" | {details}"
        
        print(result)
        return success

    def test_frontend_loads(self):
        """Test if frontend loads without errors"""
        try:
            response = requests.get(self.base_url, timeout=10)
            success = response.status_code == 200 and "<!doctype html>" in response.text.lower()
            details = f"Status: {response.status_code}"
            return self.log_test("Frontend Loads", success, details)
        except Exception as e:
            return self.log_test("Frontend Loads", False, f"Error: {str(e)}")

    def test_dashboard_route(self):
        """Test if dashboard route is accessible"""
        try:
            response = requests.get(f"{self.base_url}/dashboard", timeout=10)
            success = response.status_code == 200 and "<!doctype html>" in response.text.lower()
            details = f"Status: {response.status_code}"
            return self.log_test("Dashboard Route", success, details)
        except Exception as e:
            return self.log_test("Dashboard Route", False, f"Error: {str(e)}")

    def test_static_assets(self):
        """Test if static assets are loading"""
        try:
            # Test if bundle.js is accessible
            response = requests.get(f"{self.base_url}/static/js/bundle.js", timeout=10)
            success = response.status_code == 200
            details = f"Bundle.js Status: {response.status_code}"
            return self.log_test("Static Assets", success, details)
        except Exception as e:
            return self.log_test("Static Assets", False, f"Error: {str(e)}")

    def run_tests(self):
        """Run all frontend tests"""
        print("🚀 Starting Frontend Tests")
        print(f"📍 Testing: {self.base_url}")
        print("=" * 60)

        self.test_frontend_loads()
        self.test_dashboard_route()
        self.test_static_assets()

        return self.tests_passed == self.tests_run

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 60)
        print("📊 FRONTEND TEST SUMMARY")
        print("=" * 60)
        print(f"Total Tests: {self.tests_run}")
        print(f"Passed: {self.tests_passed}")
        print(f"Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%" if self.tests_run > 0 else "0%")
        
        return self.tests_passed == self.tests_run

def main():
    tester = FrontendTester()
    
    try:
        success = tester.run_tests()
        all_passed = tester.print_summary()
        return 0 if all_passed else 1
    except Exception as e:
        print(f"\n💥 Unexpected error: {str(e)}")
        return 1

if __name__ == "__main__":
    sys.exit(main())
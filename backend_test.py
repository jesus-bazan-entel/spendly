#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
import uuid

class CashFlowAPITester:
    def __init__(self, base_url="https://cash-flow-app-88.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.session_token = None  # Will be set after authentication
        self.user_id = None
        self.headers = {
            'Content-Type': 'application/json'
        }
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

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
        self.test_results.append({
            "name": name,
            "success": success,
            "details": details
        })
        return success

    def test_email_register(self, email, password, name):
        """Test email registration"""
        try:
            data = {
                "email": email,
                "password": password,
                "name": name
            }
            response = requests.post(f"{self.api_url}/auth/register", json=data, timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                response_data = response.json()
                self.session_token = response_data.get('session_token')
                self.user_id = response_data.get('user', {}).get('id')
                if self.session_token:
                    self.headers['Authorization'] = f'Bearer {self.session_token}'
                details += f" | User: {response_data.get('user', {}).get('name', 'Unknown')}"
            else:
                details += f" | Error: {response.text[:100]}"
            return self.log_test("Auth - Email Registration", success, details)
        except Exception as e:
            return self.log_test("Auth - Email Registration", False, f"Error: {str(e)}")

    def test_email_login(self, email, password):
        """Test email login"""
        try:
            data = {
                "email": email,
                "password": password
            }
            response = requests.post(f"{self.api_url}/auth/login", json=data, timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                response_data = response.json()
                self.session_token = response_data.get('session_token')
                self.user_id = response_data.get('user', {}).get('id')
                if self.session_token:
                    self.headers['Authorization'] = f'Bearer {self.session_token}'
                details += f" | User: {response_data.get('user', {}).get('name', 'Unknown')}"
            else:
                details += f" | Error: {response.text[:100]}"
            return self.log_test("Auth - Email Login", success, details)
        except Exception as e:
            return self.log_test("Auth - Email Login", False, f"Error: {str(e)}")

    def test_password_validation(self):
        """Test password validation (minimum 6 characters)"""
        try:
            # Test with short password
            data = {
                "email": f"test_short_{uuid.uuid4().hex[:8]}@test.com",
                "password": "123",  # Too short
                "name": "Test User"
            }
            response = requests.post(f"{self.api_url}/auth/register", json=data, timeout=10)
            # Should fail with validation error
            success = response.status_code != 200
            details = f"Status: {response.status_code} (should fail for short password)"
            if not success:
                details += " | ERROR: Short password was accepted"
            return self.log_test("Auth - Password Validation (short)", success, details)
        except Exception as e:
            return self.log_test("Auth - Password Validation (short)", False, f"Error: {str(e)}")

    def test_duplicate_email(self, email):
        """Test duplicate email registration"""
        try:
            data = {
                "email": email,
                "password": "password123",
                "name": "Duplicate User"
            }
            response = requests.post(f"{self.api_url}/auth/register", json=data, timeout=10)
            # Should fail with 400 status
            success = response.status_code == 400
            details = f"Status: {response.status_code}"
            if success:
                details += " | Correctly rejected duplicate email"
            else:
                details += " | ERROR: Duplicate email was accepted"
            return self.log_test("Auth - Duplicate Email Rejection", success, details)
        except Exception as e:
            return self.log_test("Auth - Duplicate Email Rejection", False, f"Error: {str(e)}")

    def test_wrong_password(self, email):
        """Test login with wrong password"""
        try:
            data = {
                "email": email,
                "password": "wrongpassword"
            }
            response = requests.post(f"{self.api_url}/auth/login", json=data, timeout=10)
            # Should fail with 401 status
            success = response.status_code == 401
            details = f"Status: {response.status_code}"
            if success:
                details += " | Correctly rejected wrong password"
            else:
                details += " | ERROR: Wrong password was accepted"
            return self.log_test("Auth - Wrong Password Rejection", success, details)
        except Exception as e:
            return self.log_test("Auth - Wrong Password Rejection", False, f"Error: {str(e)}")

    def test_auth_me(self):
        """Test authentication endpoint"""
        try:
            response = requests.get(f"{self.api_url}/auth/me", headers=self.headers, timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                details += f" | User: {data.get('name', 'Unknown')}"
            return self.log_test("Auth - Get Current User", success, details)
        except Exception as e:
            return self.log_test("Auth - Get Current User", False, f"Error: {str(e)}")

    def test_create_transaction(self, transaction_data):
        """Test creating a transaction"""
        try:
            response = requests.post(
                f"{self.api_url}/transactions", 
                json=transaction_data, 
                headers=self.headers,
                timeout=10
            )
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                transaction_id = data.get('id')
                details += f" | ID: {transaction_id}"
                return self.log_test(f"Create Transaction ({transaction_data['type']} - {transaction_data['currency']})", success, details), transaction_id
            else:
                details += f" | Response: {response.text[:100]}"
                return self.log_test(f"Create Transaction ({transaction_data['type']} - {transaction_data['currency']})", success, details), None
        except Exception as e:
            return self.log_test(f"Create Transaction ({transaction_data['type']} - {transaction_data['currency']})", False, f"Error: {str(e)}"), None

    def test_get_transactions(self, filters=None):
        """Test getting transactions with optional filters"""
        try:
            params = filters or {}
            response = requests.get(
                f"{self.api_url}/transactions", 
                params=params,
                headers=self.headers,
                timeout=10
            )
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                count = len(data)
                details += f" | Count: {count}"
                filter_desc = ", ".join([f"{k}={v}" for k, v in (filters or {}).items()])
                test_name = f"Get Transactions" + (f" (filters: {filter_desc})" if filter_desc else "")
                return self.log_test(test_name, success, details), data
            else:
                details += f" | Response: {response.text[:100]}"
                return self.log_test("Get Transactions", success, details), []
        except Exception as e:
            return self.log_test("Get Transactions", False, f"Error: {str(e)}"), []

    def test_update_transaction(self, transaction_id, update_data):
        """Test updating a transaction"""
        try:
            response = requests.put(
                f"{self.api_url}/transactions/{transaction_id}", 
                json=update_data, 
                headers=self.headers,
                timeout=10
            )
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                details += f" | Updated amount: {data.get('amount', 'N/A')}"
            else:
                details += f" | Response: {response.text[:100]}"
            return self.log_test("Update Transaction", success, details)
        except Exception as e:
            return self.log_test("Update Transaction", False, f"Error: {str(e)}")

    def test_delete_transaction(self, transaction_id):
        """Test deleting a transaction"""
        try:
            response = requests.delete(
                f"{self.api_url}/transactions/{transaction_id}", 
                headers=self.headers,
                timeout=10
            )
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                details += f" | Message: {data.get('message', 'N/A')}"
            else:
                details += f" | Response: {response.text[:100]}"
            return self.log_test("Delete Transaction", success, details)
        except Exception as e:
            return self.log_test("Delete Transaction", False, f"Error: {str(e)}")

    def test_analytics_summary(self, filters=None):
        """Test analytics summary endpoint"""
        try:
            params = filters or {}
            response = requests.get(
                f"{self.api_url}/analytics/summary", 
                params=params,
                headers=self.headers,
                timeout=10
            )
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                pen_balance = data.get('totals', {}).get('PEN', {}).get('balance', 0)
                usd_balance = data.get('totals', {}).get('USD', {}).get('balance', 0)
                details += f" | PEN Balance: {pen_balance}, USD Balance: {usd_balance}"
            else:
                details += f" | Response: {response.text[:100]}"
            return self.log_test("Analytics Summary", success, details)
        except Exception as e:
            return self.log_test("Analytics Summary", False, f"Error: {str(e)}")

    def test_logout(self):
        """Test logout endpoint"""
        try:
            response = requests.post(f"{self.api_url}/auth/logout", headers=self.headers, timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                details += f" | Message: {data.get('message', 'N/A')}"
            return self.log_test("Auth - Logout", success, details)
        except Exception as e:
            return self.log_test("Auth - Logout", False, f"Error: {str(e)}")

    def run_comprehensive_test(self):
        """Run all tests in sequence"""
        print("🚀 Starting Cash Flow API Tests - Dual Authentication")
        print(f"📍 Testing against: {self.api_url}")
        print("=" * 60)

        # Test 1: Email Authentication Flow
        print("\n🔐 Testing Email Authentication...")
        
        # Generate unique test user
        test_email = f"test_user_{uuid.uuid4().hex[:8]}@test.com"
        test_password = "testpass123"
        test_name = "Test User"
        
        # Test password validation
        self.test_password_validation()
        
        # Test registration
        if not self.test_email_register(test_email, test_password, test_name):
            print("❌ Email registration failed - continuing with existing user")
            # Try to login with existing test user
            if not self.test_email_login("prueba@test.com", "password123"):
                print("❌ Email login failed - stopping tests")
                return False
        
        # Test duplicate email
        self.test_duplicate_email(test_email)
        
        # Test wrong password
        self.test_wrong_password(test_email)
        
        # Test current user endpoint
        if not self.test_auth_me():
            print("❌ Authentication check failed - stopping tests")
            return False

        # Test 2: Create transactions (different types and currencies)
        test_transactions = [
            {
                "type": "income",
                "amount": 1500.00,
                "currency": "PEN",
                "category": "Salud",
                "description": "Consulta médica",
                "date": "2025-01-20"
            },
            {
                "type": "expense",
                "amount": 250.50,
                "currency": "PEN",
                "category": "Comida",
                "description": "Almuerzo restaurante",
                "date": "2025-01-20"
            },
            {
                "type": "income",
                "amount": 500.00,
                "currency": "USD",
                "category": "Sin categoría",
                "description": "Freelance work",
                "date": "2025-01-19"
            },
            {
                "type": "expense",
                "amount": 75.25,
                "currency": "USD",
                "category": "Entretenimiento",
                "description": "Movie tickets",
                "date": "2025-01-19"
            },
            {
                "type": "expense",
                "amount": 120.00,
                "currency": "PEN",
                "category": "Personalizada",
                "custom_category": "Regalos",
                "description": "Regalo cumpleaños",
                "date": "2025-01-18"
            }
        ]

        created_ids = []
        for transaction in test_transactions:
            success, transaction_id = self.test_create_transaction(transaction)
            if success and transaction_id:
                created_ids.append(transaction_id)

        # Test 3: Get all transactions
        success, transactions = self.test_get_transactions()
        
        # Test 4: Test filters
        filter_tests = [
            {"type": "income"},
            {"type": "expense"},
            {"currency": "PEN"},
            {"currency": "USD"},
            {"category": "Comida"},
            {"start_date": "2025-01-19", "end_date": "2025-01-20"}
        ]
        
        for filters in filter_tests:
            self.test_get_transactions(filters)

        # Test 5: Update transaction (if we have any)
        if created_ids:
            update_data = {
                "amount": 300.00,
                "description": "Updated description"
            }
            self.test_update_transaction(created_ids[0], update_data)

        # Test 6: Analytics
        self.test_analytics_summary()
        self.test_analytics_summary({"currency": "PEN"})
        self.test_analytics_summary({"currency": "USD"})

        # Test 7: Delete one transaction (if we have any)
        if created_ids:
            self.test_delete_transaction(created_ids[-1])

        # Test 8: Logout
        self.test_logout()

        return True

    def print_summary(self):
        """Print test summary"""
        print("\n" + "=" * 60)
        print("📊 TEST SUMMARY")
        print("=" * 60)
        print(f"Total Tests: {self.tests_run}")
        print(f"Passed: {self.tests_passed}")
        print(f"Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%" if self.tests_run > 0 else "0%")
        
        # Show failed tests
        failed_tests = [r for r in self.test_results if not r['success']]
        if failed_tests:
            print("\n❌ FAILED TESTS:")
            for test in failed_tests:
                print(f"  • {test['name']}: {test['details']}")
        
        return self.tests_passed == self.tests_run

def main():
    tester = CashFlowAPITester()
    
    try:
        success = tester.run_comprehensive_test()
        tester.print_summary()
        return 0 if success else 1
    except KeyboardInterrupt:
        print("\n⚠️  Tests interrupted by user")
        return 1
    except Exception as e:
        print(f"\n💥 Unexpected error: {str(e)}")
        return 1

if __name__ == "__main__":
    sys.exit(main())
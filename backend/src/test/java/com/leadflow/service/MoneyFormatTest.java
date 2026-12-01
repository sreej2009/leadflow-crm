package com.leadflow.service;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MoneyFormatTest {

    @Test
    void usesIndianDigitGrouping() {
        assertEquals("₹0", LeadService.money(BigDecimal.ZERO));
        assertEquals("₹999", LeadService.money(new BigDecimal("999")));
        assertEquals("₹1,000", LeadService.money(new BigDecimal("1000.00")));
        assertEquals("₹18,000", LeadService.money(new BigDecimal("18000")));
        assertEquals("₹2,50,000", LeadService.money(new BigDecimal("250000")));
        assertEquals("₹24,50,000", LeadService.money(new BigDecimal("2450000")));
        assertEquals("₹6,75,00,000", LeadService.money(new BigDecimal("67500000")));
        assertEquals("₹12,345.50", LeadService.money(new BigDecimal("12345.5")));
    }
}

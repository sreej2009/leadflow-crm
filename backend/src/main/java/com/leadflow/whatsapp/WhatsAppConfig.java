package com.leadflow.whatsapp;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Chooses the WhatsApp provider: the real Cloud API when credentials are set, otherwise demo mode. */
@Configuration
@EnableConfigurationProperties(WhatsAppProperties.class)
public class WhatsAppConfig {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppConfig.class);

    @Bean
    WhatsAppProvider whatsAppProvider(WhatsAppProperties props) {
        return select(props);
    }

    public static WhatsAppProvider select(WhatsAppProperties props) {
        if (props.sendingConfigured()) {
            log.info("WhatsApp: Cloud API provider enabled");
            return new CloudApiWhatsAppProvider(props);
        }
        log.info("WhatsApp: demo mode (no LEADFLOW_WHATSAPP_ACCESS_TOKEN / LEADFLOW_WHATSAPP_PHONE_NUMBER_ID set)");
        return new DemoWhatsAppProvider();
    }
}
